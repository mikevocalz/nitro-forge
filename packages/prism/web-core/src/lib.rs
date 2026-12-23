//! One state machine per WebAssembly instance. Undo retains compact metadata
//! plus references to immutable images held in the browser binding.
mod validate;

use serde_json::{json, Value};
use std::collections::{BTreeMap, VecDeque};

const MAX_INPUT: usize = 16 * 1024 * 1024;
const HISTORY_BYTES: usize = 128 * 1024 * 1024;
const STEPS: usize = 50;

struct Revision {
    label: String,
    data: String,
    images: BTreeMap<u64, usize>,
}

#[derive(Default)]
struct Core {
    revisions: VecDeque<Revision>,
    cursor: usize,
}

impl Core {
    fn retained(&self) -> BTreeMap<u64, usize> {
        self.revisions
            .iter()
            .flat_map(|r| r.images.iter().map(|(&id, &n)| (id, n)))
            .collect()
    }
    fn size(&self) -> usize {
        self.revisions
            .iter()
            .map(|r| r.data.len())
            .sum::<usize>()
            .saturating_add(
                self.retained()
                    .values()
                    .copied()
                    .fold(0usize, usize::saturating_add),
            )
    }
    fn apply(&mut self, op: u32, input: &[u8]) -> Result<(), &'static str> {
        if op != 0 && self.revisions.is_empty() {
            return Err("No active Prism project.");
        }
        match op {
            0 | 1 => {
                if input.len() > MAX_INPUT {
                    return Err("Project metadata exceeds 16 MiB.");
                }
                let request: Value =
                    serde_json::from_slice(input).map_err(|_| "Invalid project JSON.")?;
                let label = request["label"]
                    .as_str()
                    .filter(|s| s.len() <= 2048 && (op == 0 || !s.is_empty()))
                    .ok_or("Missing action label.")?;
                let project = &request["project"];
                let images = validate::project(project, &request["sizes"])?;
                let data = project.to_string();
                if op == 0 {
                    self.revisions.clear();
                } else {
                    if data == self.revisions[self.cursor].data {
                        return Ok(());
                    }
                    self.revisions.truncate(self.cursor + 1);
                }
                self.revisions.push_back(Revision {
                    label: label.into(),
                    data,
                    images,
                });
                while self.revisions.len() > 1
                    && (self.revisions.len() > STEPS + 1 || self.size() > HISTORY_BYTES)
                {
                    self.revisions.pop_front();
                }
                self.cursor = self.revisions.len() - 1;
            }
            2 => self.cursor = self.cursor.saturating_sub(1),
            3 => self.cursor = (self.cursor + 1).min(self.revisions.len() - 1),
            _ => return Err("Unknown Prism command."),
        }
        Ok(())
    }
    fn response(&self) -> String {
        let current = &self.revisions[self.cursor];
        let mut meta = json!({
            "undoLabel": if self.cursor==0 { "" } else { &current.label },
            "redoLabel": self.revisions.get(self.cursor+1).map_or("", |r|r.label.as_str()),
            "keep": self.retained().keys().collect::<Vec<_>>()
        })
        .to_string();
        // Metadata is already encoded and validated. Append without rebuilding the scene.
        meta.pop();
        meta.push_str(",\"project\":");
        meta.push_str(&current.data);
        meta.push('}');
        meta
    }
}

#[cfg(target_arch = "wasm32")]
mod bridge {
    use super::*;
    use std::cell::RefCell;
    thread_local! {
        static CORE:RefCell<Core>=RefCell::default();
        static INPUT:RefCell<Vec<u8>>=RefCell::default();
        static OUTPUT:RefCell<String>=RefCell::default();
    }
    #[no_mangle]
    pub extern "C" fn prepare(len: usize) -> *mut u8 {
        if len > MAX_INPUT || len == 0 {
            return std::ptr::null_mut();
        }
        INPUT.with_borrow_mut(|bytes| {
            bytes.resize(len, 0);
            bytes.as_mut_ptr()
        })
    }
    #[no_mangle]
    pub extern "C" fn execute(op: u32) -> *const u8 {
        let response =
            CORE.with_borrow_mut(
                |core| match INPUT.with_borrow(|bytes| core.apply(op, bytes)) {
                    Ok(()) => core.response(),
                    Err(message) => json!({"error":message}).to_string(),
                },
            );
        OUTPUT.with_borrow_mut(|out| {
            *out = response;
            out.as_ptr()
        })
    }
    #[no_mangle]
    #[allow(non_snake_case)]
    pub extern "C" fn outputLength() -> usize {
        OUTPUT.with_borrow(|out| out.len())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn layer(id: &str) -> Value {
        json!({"id":id,"name":"Title","x":0,"y":0,"width":100,"height":50,"opacity":1,
            "kind":"text","visible":true,"locked":false,"rotation":0,"blend":"source-over",
            "fill":"#ff9912","stroke":"none","strokeWidth":0,"text":"Typography"})
    }
    fn page(id: &str, layers: Vec<Value>) -> Value {
        json!({"name":"Page","id":id,"width":800,"height":1000,"margin":20,"bleed":3,
           "background":"#ffffff","layers":layers})
    }
    fn doc(title: &str) -> Value {
        json!({"label":"Edit","project":{"version":1,"title":title,"masters":[],"pages":[page("a",vec![])]},"sizes":{}})
    }
    fn run(c: &mut Core, op: u32, v: &Value) -> Result<(), &'static str> {
        c.apply(op, v.to_string().as_bytes())
    }

    #[test]
    fn history_is_atomic_and_a_new_edit_clears_redo() {
        let mut core = Core::default();
        let a = doc("one");
        run(&mut core, 0, &a).unwrap();
        run(&mut core, 1, &doc("two")).unwrap();
        core.apply(2, &[]).unwrap();
        let old = core.response();
        assert!(core.apply(1, b"{broken").is_err());
        let mut bad = a.clone();
        bad["project"]["pages"][0]["height"] = json!(50000);
        assert!(run(&mut core, 0, &bad).is_err());
        // A no-op at an earlier revision must preserve the redo stack.
        run(&mut core, 1, &a).unwrap();
        assert_eq!(core.response(), old);
        run(&mut core, 1, &doc("three")).unwrap();
        let state: Value = serde_json::from_str(&core.response()).unwrap();
        assert_eq!(state["redoLabel"], "");
        assert_eq!(state["project"]["title"], "three");
    }

    #[test]
    fn text_flows_through_pages_but_not_cycles_or_master_boundaries() {
        let mut core = Core::default();
        let mut v = doc("Magazine");
        let mut title = layer("first");
        title["linkedFrameId"] = json!("last");
        let mut body = layer("last");
        let pages = &mut v["project"];
        pages["pages"] = json!([
            page("a", vec![title.clone()]),
            page("b", vec![body.clone()])
        ]);
        run(&mut core, 0, &v).unwrap();
        let mut invalid = v.clone();
        invalid["project"]["masters"] = json!([page("m", vec![body.clone()])]);
        invalid["project"]["pages"] = json!([page("a", vec![title.clone()])]);
        assert!(run(&mut core, 1, &invalid).is_err());
        body["linkedFrameId"] = json!("first");
        v["project"]["pages"][1] = page("b", vec![body]);
        assert!(run(&mut core, 1, &v).is_err());
        v["project"]["pages"][1] = page("a", vec![title]);
        assert!(run(&mut core, 1, &v).is_err());
    }

    #[test]
    fn large_images_are_counted_once_per_history_and_evicted_as_needed() {
        let mut core = Core::default();
        let mut v = doc("Portfolio");
        let mut image = layer("image");
        image["kind"] = json!("image");
        image["src"] = json!(1);
        v["sizes"] = json!({"1":70*1024*1024,"2":70*1024*1024});
        v["project"]["pages"][0]["layers"] = json!([image]);
        run(&mut core, 0, &v).unwrap();
        v["project"]["title"] = json!("Portfolio 2");
        run(&mut core, 1, &v).unwrap();
        assert_eq!(core.cursor, 1);
        v["project"]["pages"][0]["layers"][0]["src"] = json!(2);
        run(&mut core, 1, &v).unwrap();
        assert_eq!(core.cursor, 0);
        assert_eq!(core.retained().len(), 1);
        assert!(core.retained().contains_key(&2));
        v["project"]["pages"][0]["layers"][0]["mask"] = json!(3);
        v["sizes"]["3"] = json!(20 * 1024 * 1024);
        run(&mut core, 1, &v).unwrap();
        assert!(core.retained().contains_key(&3), "a mask is kept like any image");
        v["sizes"]["3"] = json!(40 * 1024 * 1024);
        assert!(run(&mut core, 1, &v).is_err(), "masks count towards the limit");
    }

    #[test]
    fn adjustments_clipping_and_effects_are_checked() {
        let with = |extra: Value| {
            let mut l = layer("a");
            for (k, v) in extra.as_object().unwrap() {
                l[k] = v.clone();
            }
            let mut d = doc("t");
            d["project"]["pages"] = json!([page("p", vec![l])]);
            run(&mut Core::default(), 0, &d)
        };
        let levels = json!({"type":"levels","values":{"black":12,"gamma":1.4}});
        assert!(with(json!({"kind":"adjust","adjust":levels.clone(),"clip":true})).is_ok());
        assert!(with(json!({"adjust":levels})).is_err());
        assert!(with(json!({"kind":"adjust"})).is_err());
        assert!(with(json!({"kind":"adjust","adjust":{"type":"other","values":{}}})).is_err());
        assert!(with(json!({"kind":"adjust","adjust":{"type":"levels","values":{"black":"1"}}})).is_err());
        assert!(with(json!({"clip":1})).is_err());
        assert!(with(json!({"mask":1})).is_err());
        assert!(with(json!({"kind":"image","mask":1})).is_err(), "an unknown image");
        let shadow = json!({"color":"#000000","opacity":0.5,"x":-4,"y":8,"blur":12});
        assert!(with(json!({"effects":{"shadow":shadow}})).is_ok());
        assert!(with(json!({"effects":{"glow":{"color":"none","opacity":1,"blur":4}}})).is_err());
        assert!(with(json!({"effects":{"outline":{"color":"#ffffff","opacity":1,"width":-1}}})).is_err());
    }
    #[test]
    fn invalid_paints_paths_and_sources_are_rejected() {
        let mut core = Core::default();
        let mut v = doc("Poster");
        for (key, bad) in [
            ("fill", json!("url(x)")),
            ("nodes", json!([{"x":1,"y":0,"in":false}])),
            ("src", json!(88)),
            ("blur", json!(-1)),
            ("sides", json!(3.5)),
            ("kind", json!("script")),
            ("gradient", json!({"angle":90,"end":"none"})),
            ("extra", Value::Null),
        ] {
            let mut l = layer("text");
            l[key] = bad;
            v["project"]["pages"][0]["layers"] = json!([l]);
            assert!(run(&mut core, 0, &v).is_err(), "{key}");
        }
    }
}
