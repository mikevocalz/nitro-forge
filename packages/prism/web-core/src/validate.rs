//! Project schema shared with embedding/model.ts. Validate the entire candidate
//! before installing it, including graph edges across pages.
#![forbid(unsafe_code)]
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet};

type Check<T = ()> = Result<T, &'static str>;
const GEOMETRY: &str = "Invalid or out-of-range dimensions.";
const INVALID: &str = "Unsupported Prism project data.";
const LINK: &str = "Invalid link between text frames.";

fn require(test: bool, error: &'static str) -> Check {
    if test {
        Ok(())
    } else {
        Err(error)
    }
}
fn fields(v: &Value, keys: &[&str]) -> Check {
    let obj = v.as_object().ok_or(INVALID)?;
    require(obj.keys().all(|k| keys.contains(&k.as_str())), INVALID)
}
fn number(v: &Value, low: f64, high: f64) -> Check<f64> {
    v.as_f64()
        .filter(|n| (low..=high).contains(n))
        .ok_or(GEOMETRY)
}
fn text(v: &Value, limit: usize) -> Check<&str> {
    v.as_str()
        .filter(|s| s.len() <= limit && !s.contains('\0'))
        .ok_or("Missing or oversized text.")
}
fn id(v: &Value) -> Check<&str> {
    let s = text(v, 100)?;
    require(
        !s.is_empty()
            && s.bytes()
                .all(|c| c.is_ascii_alphanumeric() || b".-_:".contains(&c)),
        "Invalid item ID.",
    )?;
    Ok(s)
}
fn color(v: &Value) -> Check {
    let s = text(v, 7)?;
    require(
        s == "none"
            || (s.starts_with('#')
                && s.len() == 7
                && s[1..].bytes().all(|x| x.is_ascii_hexdigit())),
        "Invalid color.",
    )
}
fn one_of(v: &Value, options: &[&str]) -> Check {
    require(options.contains(&text(v, 48)?), INVALID)
}
fn point(v: &Value) -> Check {
    for key in ["x", "y"] {
        number(&v[key], -1e7, 1e7)?;
    }
    Ok(())
}

/// Ranges per setting live in embedding/adjust.ts. The renderer clamps to them.
fn adjustment(a: &Value) -> Check {
    fields(a, &["type", "values"])?;
    one_of(
        &a["type"],
        &[
            "exposure",
            "levels",
            "curves",
            "whiteBalance",
            "hsl",
            "vibrance",
            "colorBalance",
            "blackWhite",
            "gradientMap",
            "posterize",
            "threshold",
            "invert",
            "blur",
            "sharpen",
            "vignette",
        ],
    )?;
    let values = a["values"].as_object().ok_or(INVALID)?;
    require(values.len() <= 16, INVALID)?;
    for (name, v) in values {
        require(
            (1..=24).contains(&name.len()) && name.bytes().all(|c| c.is_ascii_alphanumeric()),
            INVALID,
        )?;
        number(v, -1000., 1000.)?;
    }
    Ok(())
}
fn effects(e: &Value) -> Check {
    fields(e, &["shadow", "glow", "outline"])?;
    for (name, sizes) in [
        ("shadow", &["x", "y", "blur"][..]),
        ("glow", &["blur"]),
        ("outline", &["width"]),
    ] {
        let Some(v) = e.get(name) else { continue };
        let mut keys = vec!["color", "opacity"];
        keys.extend(sizes);
        fields(v, &keys)?;
        color(&v["color"])?;
        require(v["color"] != "none", "An effect needs a color.")?;
        number(&v["opacity"], 0., 1.)?;
        for key in sizes {
            let low = if *key == "x" || *key == "y" { -1000. } else { 0. };
            number(&v[*key], low, 1000.)?;
        }
    }
    Ok(())
}

#[derive(Default)]
struct Limits<'a> {
    ids: BTreeSet<&'a str>,
    frames: BTreeSet<&'a str>,
    links: BTreeMap<&'a str, &'a str>,
    nodes: usize,
    images: BTreeMap<u64, usize>,
    embedded_len: u64,
}
impl<'a> Limits<'a> {
    fn named(&mut self, item: &'a Value) -> Check<&'a str> {
        let key = id(&item["id"])?;
        require(self.ids.insert(key), "Duplicate item ID.")?;
        text(&item["name"], 2048)?;
        Ok(key)
    }
    fn layer(&mut self, l: &'a Value, sizes: &Value) -> Check {
        fields(
            l,
            &[
                "id",
                "name",
                "kind",
                "x",
                "y",
                "width",
                "height",
                "rotation",
                "visible",
                "locked",
                "opacity",
                "blend",
                "fill",
                "stroke",
                "strokeWidth",
                "gradient",
                "radius",
                "sides",
                "nodes",
                "fillRule",
                "src",
                "brightness",
                "contrast",
                "saturation",
                "blur",
                "grayscale",
                "invert",
                "flipX",
                "flipY",
                "text",
                "fontFamily",
                "fontSize",
                "fontWeight",
                "italic",
                "underline",
                "letterSpacing",
                "lineHeight",
                "textAlign",
                "columns",
                "gutter",
                "linkedFrameId",
                "adjust",
                "clip",
                "effects",
                "mask",
            ],
        )?;
        let key = self.named(l)?;
        point(l)?;
        for name in ["width", "height"] {
            number(&l[name], 0.0, 1e7)?;
        }
        number(&l["rotation"], -1e7, 1e7)?;
        number(&l["opacity"], 0., 1.)?;
        number(&l["strokeWidth"], 0., 10000.)?;
        require(
            l["visible"].is_boolean() && l["locked"].is_boolean(),
            INVALID,
        )?;
        one_of(
            &l["kind"],
            &[
                "rect", "ellipse", "star", "polygon", "line", "path", "text", "image", "adjust",
            ],
        )?;
        one_of(
            &l["blend"],
            &[
                "source-over",
                "source-in",
                "source-out",
                "source-atop",
                "destination-over",
                "destination-in",
                "destination-out",
                "destination-atop",
                "lighter",
                "copy",
                "xor",
                "multiply",
                "screen",
                "overlay",
                "darken",
                "lighten",
                "color-dodge",
                "color-burn",
                "hard-light",
                "soft-light",
                "difference",
                "exclusion",
                "hue",
                "saturation",
                "color",
                "luminosity",
            ],
        )?;
        color(&l["fill"])?;
        color(&l["stroke"])?;
        if let Some(g) = l.get("gradient") {
            fields(g, &["end", "angle"])?;
            color(&g["end"])?;
            require(g["end"] != "none", "A gradient needs a second color.")?;
            number(&g["angle"], -1e7, 1e7)?;
        }
        for (name, lo, hi) in [
            ("radius", 0., 1e7),
            ("brightness", 0., 1000.),
            ("contrast", 0., 1000.),
            ("saturation", 0., 1000.),
            ("blur", 0., 250.),
            ("fontSize", 0.1, 10000.),
            ("fontWeight", 1., 1000.),
            ("letterSpacing", -1000., 1000.),
            ("lineHeight", 0.1, 20.),
            ("gutter", 0., 1e6),
        ] {
            if let Some(n) = l.get(name) {
                number(n, lo, hi)?;
            }
        }
        for (name, lo, hi) in [("sides", 3., 1000.), ("columns", 1., 64.)] {
            if let Some(n) = l.get(name) {
                require(number(n, lo, hi)?.fract() == 0., GEOMETRY)?;
            }
        }
        for name in [
            "grayscale",
            "invert",
            "flipX",
            "flipY",
            "italic",
            "underline",
            "clip",
        ] {
            if let Some(v) = l.get(name) {
                require(v.is_boolean(), INVALID)?;
            }
        }
        require(
            (l["kind"] == "adjust") == l.get("adjust").is_some(),
            "An adjustment layer needs its settings.",
        )?;
        if let Some(a) = l.get("adjust") {
            adjustment(a)?;
        }
        if let Some(e) = l.get("effects") {
            effects(e)?;
        }
        if let Some(v) = l.get("textAlign") {
            one_of(v, &["left", "center", "right"])?;
        }
        if let Some(v) = l.get("fillRule") {
            one_of(v, &["evenodd", "nonzero"])?;
        }
        if let Some(v) = l.get("text") {
            text(v, 2 * 1024 * 1024)?;
        }
        if let Some(v) = l.get("fontFamily") {
            let family = text(v, 256)?;
            require(
                !family.trim().is_empty()
                    && family
                        .chars()
                        .all(|c| c.is_alphanumeric() || " ,-_.".contains(c)),
                "Invalid font family.",
            )?;
        }
        if l["kind"] == "text" {
            self.frames.insert(key);
        }
        if let Some(v) = l.get("linkedFrameId") {
            require(l["kind"] == "text", LINK)?;
            self.links.insert(key, id(v)?);
        }
        require(
            l.get("mask").is_none() || l["kind"] == "image" || l["kind"] == "adjust",
            "Only pixel and adjustment layers can hold a mask.",
        )?;
        // A new Pixel layer is transparent until the first stroke.
        for image in ["src", "mask"].iter().filter_map(|k| l.get(*k)) {
            let asset = image.as_u64().ok_or("Image data is missing.")?;
            let len = sizes[asset.to_string()]
                .as_u64()
                .filter(|n| (1..=96 * 1024 * 1024).contains(n))
                .ok_or(INVALID)?;
            // Files embed the full URL for each image, including duplicated layers.
            self.embedded_len += len;
            self.images.insert(asset, len as usize);
        }
        if let Some(nodes) = l.get("nodes") {
            let nodes = nodes.as_array().ok_or(INVALID)?;
            self.nodes += nodes.len();
            require(self.nodes <= 250000, "Too many path nodes.")?;
            for n in nodes {
                fields(n, &["x", "y", "in", "out", "move", "close"])?;
                point(n)?;
                for name in ["in", "out"] {
                    if let Some(h) = n.get(name) {
                        fields(h, &["x", "y"])?;
                        point(h)?;
                    }
                }
                for name in ["move", "close"] {
                    if let Some(b) = n.get(name) {
                        require(b.is_boolean(), INVALID)?;
                    }
                }
            }
        }
        Ok(())
    }
    fn links(&self) -> Check {
        let mut targets = BTreeSet::new();
        for &end in self.links.values() {
            require(self.frames.contains(end) && targets.insert(end), LINK)?;
        }
        // With at most one incoming and outgoing edge per frame, every
        // non-cyclic chain begins at one of the frames without an input.
        let mut traversed = 0;
        for mut key in self.frames.difference(&targets) {
            while let Some(next) = self.links.get(key) {
                traversed += 1;
                key = next;
            }
        }
        require(traversed == self.links.len(), LINK)
    }
}

pub(crate) fn project(doc: &Value, sizes: &Value) -> Check<BTreeMap<u64, usize>> {
    fields(doc, &["version", "title", "pages", "masters"])?;
    require(doc["version"] == 1, "Unsupported Prism file version.")?;
    text(&doc["title"], 2048)?;
    let pages = doc["pages"].as_array().ok_or(INVALID)?;
    let masters = doc["masters"].as_array().ok_or(INVALID)?;
    require(
        !pages.is_empty() && pages.len() + masters.len() <= 512,
        "A project needs 1 to 512 pages including masters.",
    )?;
    let mut limits = Limits::default();
    let mut master_ids = BTreeSet::new();
    let mut count = 0;
    for (i, p) in masters.iter().chain(pages).enumerate() {
        fields(
            p,
            &[
                "id",
                "name",
                "width",
                "height",
                "background",
                "layers",
                "margin",
                "bleed",
                "masterId",
            ],
        )?;
        let key = limits.named(p)?;
        if i < masters.len() {
            master_ids.insert(key);
        }
        if let Some(m) = p.get("masterId") {
            require(
                i >= masters.len() && master_ids.contains(id(m)?),
                "Missing or recursive master page.",
            )?;
        }
        color(&p["background"])?;
        let w = number(&p["width"], 1., 16384.)?;
        let h = number(&p["height"], 1., 16384.)?;
        number(&p["margin"], 0., 16384.)?;
        let bleed = number(&p["bleed"], 0., 4096.)?;
        require(
            (w + 2. * bleed).ceil() * (h + 2. * bleed).ceil() <= 33554432.
                && w.max(h) + 2. * bleed <= 16384.,
            "Page including bleed exceeds 32 megapixels or 16,384 pixels per side.",
        )?;
        let layers = p["layers"].as_array().ok_or(INVALID)?;
        count += layers.len();
        require(count <= 12000, "Too many layers.")?;
        for layer in layers {
            limits.layer(layer, sizes)?;
        }
        // Each master is an independent story graph. Document pages can thread
        // text across one another, but not into a repeating master frame.
        if i < masters.len() {
            limits.links()?;
            limits.frames.clear();
            limits.links.clear();
        }
    }
    limits.links()?;
    require(
        limits.embedded_len <= 96 * 1024 * 1024,
        "Embedded images exceed 96 MiB.",
    )?;
    Ok(limits.images)
}
