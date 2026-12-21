use std::f32::consts::TAU;
use windows::Win32::{Media::Audio::*, System::Com::*};

const N: usize = 4096;
#[derive(Clone, Default, serde::Serialize)]
pub struct Levels {
    pub volume: f32,
    pub spectrum: [f32; 32],
    pub audio_state: u8, // 0 disabled, 1 loopback, 2 peak meter only, 3 unavailable
}
struct Analyzer {
    samples: Box<[f32; N]>,
    pos: usize,
    rate: f32,
    levels: Levels,
}
impl Analyzer {
    fn new(rate: u32) -> Self {
        Self {
            samples: Box::new([0.; N]),
            pos: 0,
            rate: rate as f32,
            levels: Levels {
                audio_state: 1,
                ..Default::default()
            },
        }
    }
    fn push(&mut self, x: f32) {
        self.samples[self.pos] = x;
        self.pos = (self.pos + 1) % N;
    }
    fn analyze(&mut self) {
        let mut bins = [(0f32, 0f32); N];
        for i in 0..N {
            let j = i.reverse_bits() >> (usize::BITS - N.trailing_zeros());
            bins[j].0 =
                self.samples[(self.pos + i) % N] * (0.5 - 0.5 * (TAU * i as f32 / N as f32).cos());
        }
        // In-place radix-2 FFT of a Hann-windowed block.
        let mut len = 2;
        while len <= N {
            let (s, c) = (-TAU / len as f32).sin_cos();
            for block in bins.chunks_exact_mut(len) {
                let (mut re, mut im) = (1., 0.);
                for i in 0..len / 2 {
                    let (a, b) = block[i];
                    let (x, y) = block[i + len / 2];
                    let (u, v) = (re * x - im * y, re * y + im * x);
                    block[i] = (a + u, b + v);
                    block[i + len / 2] = (a - u, b - v);
                    (re, im) = (re * c - im * s, re * s + im * c);
                }
            }
            len *= 2;
        }
        let mut power = [0f32; 32];
        for (i, &(x, y)) in bins[..N / 2].iter().enumerate().skip(1) {
            let hz = i as f32 * self.rate / N as f32;
            if !(25.0..=18000.).contains(&hz) {
                continue;
            }
            let band = ((hz / 25.).ln() * (32. / 720f32.ln())) as usize;
            power[band.min(31)] += x * x + y * y;
        }
        for (level, p) in self.levels.spectrum.iter_mut().zip(power) {
            let amplitude = p.sqrt() * 4. / N as f32;
            let value = ((amplitude.max(1e-5).log10() + 3.5) / 3.5).clamp(0., 1.);
            *level = value.max(*level * 0.82)
        }
    }
}
struct Capture {
    client: IAudioClient,
    reader: IAudioCaptureClient,
    analyzer: Analyzer,
    stride: usize,
    bytes: usize,
    float: bool,
}
impl Drop for Capture {
    fn drop(&mut self) {
        unsafe {
            let _ = self.client.Stop();
        }
    }
}
impl Capture {
    fn prepare(device: &IMMDevice) -> Option<Self> {
        unsafe {
            let client: IAudioClient = device.Activate(CLSCTX_ALL, None).ok()?;
            let ptr = client.GetMixFormat().ok()?;
            let format = ptr.read_unaligned();
            let kind = if format.wFormatTag == 0xfffe && format.cbSize >= 22 {
                let sub = ptr
                    .cast::<WAVEFORMATEXTENSIBLE>()
                    .read_unaligned()
                    .SubFormat;
                sub.data1
            } else {
                format.wFormatTag as u32
            };
            let bytes = usize::from(format.wBitsPerSample) / 8;
            let stride = usize::from(format.nBlockAlign);
            let valid = matches!((kind, bytes), (3, 4) | (1, 2..=4))
                && format.nChannels > 0
                && stride == bytes * usize::from(format.nChannels)
                && format.nSamplesPerSec > 0;
            let initialized = valid
                && client
                    .Initialize(
                        AUDCLNT_SHAREMODE_SHARED,
                        AUDCLNT_STREAMFLAGS_LOOPBACK,
                        2_000_000,
                        0,
                        ptr,
                        None,
                    )
                    .is_ok();
            CoTaskMemFree(Some(ptr.cast()));
            if !initialized {
                return None;
            }
            let reader = client.GetService::<IAudioCaptureClient>().ok()?;

            Some(Self {
                client,
                reader,
                analyzer: Analyzer::new(format.nSamplesPerSec),
                stride,
                bytes,
                float: kind == 3,
            })
        }
    }
    fn read(&mut self) -> windows::core::Result<Levels> {
        let mut got = false;
        let mut peak = 0f32;
        unsafe {
            while self.reader.GetNextPacketSize()? > 0 {
                let (mut data, mut count, mut flags) = (std::ptr::null_mut(), 0, 0);
                self.reader
                    .GetBuffer(&mut data, &mut count, &mut flags, None, None)?;
                if count == 0 {
                    break;
                }
                got = true;
                if data.is_null() || flags & AUDCLNT_BUFFERFLAGS_SILENT.0 as u32 != 0 {
                    for _ in 0..count {
                        self.analyzer.push(0.)
                    }
                } else {
                    // WASAPI owns this buffer only until ReleaseBuffer.
                    let packet = std::slice::from_raw_parts(data, count as usize * self.stride);
                    for frame in packet.chunks_exact(self.stride) {
                        let mut mono = 0.;
                        for ch in frame.chunks_exact(self.bytes) {
                            let x = match self.bytes {
                                2 => i16::from_le_bytes([ch[0], ch[1]]) as f32 / 32768.,
                                3 => {
                                    i32::from_le_bytes([0, ch[0], ch[1], ch[2]]) as f32
                                        / 2147483648.
                                }
                                _ if self.float => f32::from_le_bytes([ch[0], ch[1], ch[2], ch[3]]),
                                _ => {
                                    i32::from_le_bytes([ch[0], ch[1], ch[2], ch[3]]) as f32
                                        / 2147483648.
                                }
                            };
                            if x.is_finite() {
                                peak = peak.max(x.abs());
                                mono += x.clamp(-1., 1.)
                            }
                        }
                        self.analyzer.push(mono / (self.stride / self.bytes) as f32);
                    }
                }
                self.reader.ReleaseBuffer(count)?;
            }
        }
        if got {
            self.analyzer.analyze()
        } else {
            self.analyzer.samples.fill(0.);
            for v in &mut self.analyzer.levels.spectrum {
                *v *= 0.8
            }
        }
        self.analyzer.levels.volume = peak.min(1.);
        Ok(self.analyzer.levels.clone())
    }
}
#[derive(Default)]
pub struct Output {
    id: String,
    capture: Option<Capture>,
    meter: Option<Endpoints::IAudioMeterInformation>,
}
impl Output {
    fn refresh(&mut self) -> Option<()> {
        unsafe {
            let e: IMMDeviceEnumerator =
                CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
            let d = e.GetDefaultAudioEndpoint(eRender, eMultimedia).ok()?;
            let ptr = d.GetId().ok()?;
            let id = ptr.to_string();
            CoTaskMemFree(Some(ptr.0.cast()));
            let id = id.ok()?;
            if self.id != id || self.capture.is_none() {
                self.id = id;
                self.meter = d.Activate(CLSCTX_ALL, None).ok();
                self.capture = Capture::prepare(&d).filter(|c| c.client.Start().is_ok())
            }
            Some(())
        }
    }
    pub fn poll(&mut self, on: bool, refresh: bool) -> Levels {
        if !on {
            if !self.id.is_empty() {
                *self = Self::default()
            }
            return Levels::default();
        }
        if refresh && self.refresh().is_none() {
            *self = Self::default()
        }
        if let Some(c) = self.capture.as_mut() {
            if let Ok(levels) = c.read() {
                return levels;
            }
            self.capture = None
        }
        let peak = self
            .meter
            .as_ref()
            .and_then(|m| unsafe { m.GetPeakValue().ok() });
        Levels {
            volume: peak.unwrap_or_default(),
            audio_state: if peak.is_some() { 2 } else { 3 },
            ..Default::default()
        }
    }
}
#[test]
fn split_tones_and_silence() {
    for rate in [44100, 48000] {
        for (freq, range) in [(80., 0..10), (1000., 10..20), (8000., 20..32)] {
            let mut a = Analyzer::new(rate);
            a.analyze();
            assert_eq!(a.levels.spectrum, [0.; 32]);
            for i in 0..N {
                a.push(0.2 * (TAU * freq * i as f32 / rate as f32).sin())
            }
            a.analyze();
            let (i, peak) = a
                .levels
                .spectrum
                .iter()
                .enumerate()
                .max_by(|a, b| a.1.total_cmp(b.1))
                .unwrap();
            assert!(range.contains(&i) && *peak > 0.65, "{freq}Hz {i} {peak}");
        }
    }
}

#[test]
#[ignore]
fn output_initialization_only() {
    crate::desktop::init();
    unsafe {
        let e: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).expect("audio service");
        let d = e
            .GetDefaultAudioEndpoint(eRender, eMultimedia)
            .expect("default render endpoint");
        let c = Capture::prepare(&d).expect("WASAPI shared loopback initialization");
        println!(
            "Ready: {} Hz, {} channels, {} bit, float={}",
            c.analyzer.rate,
            c.stride / c.bytes,
            c.bytes * 8,
            c.float
        );
    }
}
