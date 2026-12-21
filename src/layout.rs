use serde::{Deserialize, Serialize};
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Display {
    pub id: String,
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    Individual,
    Span,
    Clone,
}
pub fn bounds(screens: &[Display]) -> Option<Display> {
    let mut d = screens.first()?.clone();
    for s in screens {
        let right = (d.x + d.w).max(s.x + s.w);
        let bottom = (d.y + d.h).max(s.y + s.h);
        d.x = d.x.min(s.x);
        d.y = d.y.min(s.y);
        d.w = right - d.x;
        d.h = bottom - d.y;
    }
    Some(d)
}
#[test]
fn offset_ultrawide() {
    let screens = [
        (0, 0, 3440, 1440),
        (-1920, 135, 1920, 1080),
        (3440, 138, 1920, 1080),
    ]
    .map(|(x, y, w, h)| Display {
        id: x.to_string(),
        x,
        y,
        w,
        h,
    });
    let d = bounds(&screens).unwrap();
    assert_eq!((d.x, d.y, d.w, d.h), (-1920, 0, 7280, 1440));
    assert!(bounds(&[]).is_none());
}
