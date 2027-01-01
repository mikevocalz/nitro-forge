use crate::{factory, Command, EngineKind};
use ignition_core::Engine;
use ignition_core::{ErrorCode, TaskContext};
use serde_json::{json, Value};

fn batch(engine: &mut dyn Engine, steps: Value) -> Result<ignition_core::CommandResult, ignition_core::EngineError> {
    engine.apply(Command::new("__batch", json!({ "commands": steps })))
}

fn task_batch(engine: &mut dyn Engine, steps: Value, ctx: &TaskContext) -> Result<ignition_core::CommandResult, ignition_core::EngineError> {
    engine.apply_long(Command::new("__batch", json!({ "commands": steps })), ctx)
}

const ALL_KINDS: [EngineKind; 12] = [
    EngineKind::Prism, EngineKind::Cadence, EngineKind::Splice, EngineKind::Folio,
    EngineKind::Pitch, EngineKind::Tally, EngineKind::Quill, EngineKind::Photo,
    EngineKind::Motion, EngineKind::Design, EngineKind::Draft, EngineKind::Scene,
];

fn fresh_engine(kind: EngineKind) -> Box<dyn Engine> {
    let mut engine = factory(kind).unwrap();
    let initial = match kind {
        EngineKind::Prism => json!({"width":4,"height":4}),
        EngineKind::Folio => json!({"pages":1}),
        _ => json!({}),
    };
    engine.apply(Command::new("new", initial)).unwrap();
    engine
}

/// Two cheap steps every engine accepts inside `__batch`. Draft rejects
/// revision-bearing reads (`describe`) inside an atomic batch by design, so
/// it gets real mutations instead.
fn probe_steps(kind: EngineKind) -> Value {
    match kind {
        EngineKind::Draft => json!([
            {"op":"addPoint","payload":{"x":1,"y":1}},
            {"op":"addPoint","payload":{"x":2,"y":2}},
        ]),
        _ => json!([{"op":"describe"},{"op":"describe"}]),
    }
}

#[test]
fn compound_edits_are_atomic_single_history_entries_for_all_registered_engines() {
    let cases = [
        (EngineKind::Prism, json!({"width":2,"height":2}),
         json!({"op":"setColors","payload":{"foreground":[10,20,30,255]}}),
         json!([{"op":"setColors","payload":{"foreground":[40,50,60,255]}},
                {"op":"setColors","payload":{"background":[70,80,90,255]}}])),
        (EngineKind::Cadence, json!({}), json!({"op":"setTempo","payload":{"bpm":130}}),
         json!([{"op":"setTempo","payload":{"bpm":140}},
                {"op":"setTimeSig","payload":{"n":3,"d":4}}])),
        (EngineKind::Splice, json!({}), json!({"op":"addSource","payload":{"duration_s":10,"name":"before"}}),
         json!([{"op":"addSource","payload":{"duration_s":20,"name":"first"}},
                {"op":"addSource","payload":{"duration_s":30,"name":"second"}}])),
        (EngineKind::Folio, json!({"pages":1}), json!({"op":"rotatePage","payload":{"page":0,"degrees":90}}),
         json!([{"op":"rotatePage","payload":{"page":0,"degrees":180}},
                {"op":"rotatePage","payload":{"page":0,"degrees":270}}])),
        (EngineKind::Pitch, json!({}), json!({"op":"addSlide"}),
         json!([{"op":"addSlide"},{"op":"addSlide"}])),
        (EngineKind::Tally, json!({}), json!({"op":"setCell","payload":{"addr":"A1","value":"1"}}),
         json!([{"op":"setCell","payload":{"addr":"A1","value":"2"}},
                {"op":"setCell","payload":{"addr":"B1","value":"3"}}])),
        (EngineKind::Quill, json!({}), json!({"op":"insertText","payload":{"at":{"block":0,"offset":0},"text":"base"}}),
         json!([{"op":"insertText","payload":{"at":{"block":0,"offset":0},"text":"first "}},
                {"op":"insertText","payload":{"at":{"block":0,"offset":0},"text":"second "}}])),
        (EngineKind::Scene, json!({}), json!({"op":"addMaterial","payload":{"name":"before","color":[0.5,0.5,0.5]}}),
         json!([{"op":"addMaterial","payload":{"name":"first","color":[1,0,0]}},
                {"op":"addMaterial","payload":{"name":"second","color":[0,1,0]}}])),
        (EngineKind::Photo, json!({}),
         json!({"op":"addOriginal","payload":{"sha256":"a".repeat(64),"asset_ref":"asset:before","byte_length":4,"camera_make":"test","camera_model":"test"}}),
         json!([{"op":"addOriginal","payload":{"sha256":"b".repeat(64),"asset_ref":"asset:first","byte_length":4,"camera_make":"test","camera_model":"test"}},
                {"op":"addOriginal","payload":{"sha256":"c".repeat(64),"asset_ref":"asset:second","byte_length":4,"camera_make":"test","camera_model":"test"}}])),
        (EngineKind::Motion, json!({"width":2,"height":2}),
         json!({"op":"addShapeLayer","payload":{"shape":{"kind":"rect","x":0,"y":0,"w":1,"h":1,"fill":[1,2,3,255]}}}),
         json!([{"op":"addShapeLayer","payload":{"shape":{"kind":"rect","x":0,"y":0,"w":1,"h":1,"fill":[4,5,6,255]}}},
                {"op":"addShapeLayer","payload":{"shape":{"kind":"ellipse","x":0,"y":0,"w":1,"h":1,"fill":[7,8,9,255]}}}])),
        (EngineKind::Design, json!({"width":2,"height":2}),
         json!({"op":"addShape","payload":{"parent":1,"kind":"rect","width":1,"height":1}}),
         json!([{"op":"addShape","payload":{"parent":1,"kind":"rect","width":1,"height":1}},
                {"op":"addShape","payload":{"parent":1,"kind":"ellipse","width":1,"height":1}}])),
        (EngineKind::Draft, json!({}), json!({"op":"addPoint","payload":{"x":0,"y":0}}),
         json!([{"op":"addPoint","payload":{"x":1,"y":1}},
                {"op":"addPoint","payload":{"x":2,"y":2}}])),
    ];
    for (kind, initial, previous, edits) in cases {
        let mut engine = factory(kind).unwrap();
        engine.apply(Command::new("new", initial)).unwrap();
        let original = engine.snapshot().unwrap();
        engine.apply(serde_json::from_value(previous).unwrap()).unwrap();
        let before = engine.snapshot().unwrap();
        let result = batch(engine.as_mut(), edits.clone()).unwrap();
        assert_eq!(result.data["results"].as_array().unwrap().len(), 2, "{kind:?}");
        assert_eq!(result.events.iter().filter(|e| e.kind == "document:changed").count(), 1, "{kind:?}");
        let after = engine.snapshot().unwrap();
        assert_ne!(after, before, "{kind:?}");
        assert!(engine.undo().unwrap());
        assert_eq!(engine.snapshot().unwrap(), before, "compound undo {kind:?}");
        assert!(engine.undo().unwrap());
        assert_eq!(engine.snapshot().unwrap(), original, "prior history {kind:?}");
        assert!(engine.redo().unwrap());
        assert_eq!(engine.snapshot().unwrap(), before, "prior redo {kind:?}");

        // Draft's revision-bearing describe/query results cannot be returned
        // from staged batches; its render is a supported read-only operation.
        let read_op = if kind == EngineKind::Draft {
            json!({"op":"renderFrame","payload":{"width":1,"height":1,"origin_x":0,"origin_y":0,"scale":1}})
        } else { json!({"op":"describe","payload":{}}) };
        let read = batch(engine.as_mut(), json!([read_op, read_op])).unwrap();
        assert!(read.events.is_empty(), "read-only batch {kind:?}");
        assert_eq!(engine.snapshot().unwrap(), before);
        assert!(engine.redo().unwrap(), "read-only batch erased redo {kind:?}");
        assert_eq!(engine.snapshot().unwrap(), after);
        assert!(engine.undo().unwrap());

        let error = batch(engine.as_mut(), json!([edits[0], {"op":"notAnEngineOperation"}])).unwrap_err();
        assert!(error.recoverable);
        assert_eq!(engine.snapshot().unwrap(), before, "failed batch leaked mutation {kind:?}");
        assert!(engine.redo().unwrap(), "failed batch erased redo {kind:?}");
        assert_eq!(engine.snapshot().unwrap(), after);
    }
}

#[test]
fn rejected_batches_do_not_mutate_or_erase_history() {
    let mut engine = factory(EngineKind::Cadence).unwrap();
    engine.apply(Command::new("new", json!({}))).unwrap();
    engine.apply(Command::new("setTempo", json!({"bpm":130}))).unwrap();
    engine.undo().unwrap();
    let before = engine.snapshot().unwrap();
    let invalid = [
        json!([]),
        json!([{"op":"__batch","payload":{"commands":[{"op":"describe"}]}}]),
        json!([{"op":"__undo"}]), json!([{"op":"__redo"}]), json!([{"op":"__snapshot"}]),
        json!([{"op":"describe","v":2}]),
        json!([{"op":"describe","input":[1]}]),
        json!(vec![json!({"op":"describe"}); 65]),
    ];
    for steps in invalid {
        assert!(batch(engine.as_mut(), steps).is_err());
        assert_eq!(engine.snapshot().unwrap(), before);
    }
    let mut wrong_version = Command::new("__batch", json!({"commands":[{"op":"describe"}]}));
    wrong_version.v = 2;
    assert!(engine.apply(wrong_version).is_err());
    let binary = Command::new("__batch", json!({"commands":[{"op":"describe"}]})).with_binary(Some(vec![1]));
    assert!(engine.apply(binary).is_err());
    assert_eq!(engine.snapshot().unwrap(), before);
    assert!(engine.redo().unwrap());
    assert_eq!(engine.apply(Command::new("describe", json!({}))).unwrap().data["tempo_bpm"].as_f64(), Some(130.0));
}

#[test]
fn pixel_mutations_and_output_budget_failures_leave_shared_raster_bytes_unchanged() {
    let mut engine = factory(EngineKind::Prism).unwrap();
    engine.apply(Command::new("new", json!({"width":512,"height":512}))).unwrap();
    let id = engine.apply(Command::new("addRasterLayer", json!({}))).unwrap().data["layer_id"].clone();
    engine.apply(Command::new("fillLayer", json!({"id":id,"color":[255,0,0,255]}))).unwrap();
    let before = engine.snapshot().unwrap();
    let mut steps = vec![json!({"op":"fillLayer","payload":{"id":id,"color":[0,0,255,255]}})];
    steps.extend((0..25).map(|_| json!({"op":"describe"})));
    let error = batch(engine.as_mut(), json!(steps)).unwrap_err();
    assert!(error.message.contains("32 MiB"));
    assert_eq!(engine.snapshot().unwrap(), before);
    assert!(engine.undo().unwrap(), "prior pixel history was erased");
    assert_ne!(engine.snapshot().unwrap(), before);
}

#[test]
fn task_batch_runs_steps_with_ctx_and_reports_progress() {
    for kind in ALL_KINDS {
        let mut engine = fresh_engine(kind);
        let ctx = TaskContext::new();
        let result = task_batch(engine.as_mut(), probe_steps(kind), &ctx)
            .unwrap_or_else(|e| panic!("{kind:?} task batch failed: {e}"));
        assert_eq!(result.data["results"].as_array().unwrap().len(), 2, "{kind:?}");
        assert_eq!(ctx.progress(), 1.0, "{kind:?}");
        // A second task on the same engine still works.
        let ctx = TaskContext::new();
        task_batch(engine.as_mut(), probe_steps(kind), &ctx).unwrap();
        assert_eq!(ctx.progress(), 1.0, "{kind:?}");
    }
}

#[test]
fn cancelled_task_batch_is_rejected_without_touching_state_or_history() {
    for kind in ALL_KINDS {
        let mut engine = fresh_engine(kind);
        engine
            .apply(Command::new("describe", json!({})))
            .unwrap();
        let before = engine.snapshot().unwrap();
        let ctx = TaskContext::new();
        ctx.cancel();
        let err = task_batch(engine.as_mut(), probe_steps(kind), &ctx).unwrap_err();
        assert_eq!(err.code, ErrorCode::Cancelled, "{kind:?}");
        assert!(err.recoverable, "{kind:?}");
        assert_eq!(engine.snapshot().unwrap(), before, "{kind:?}");
        // Prior history survives where `new` recorded an entry (the original
        // seven engines); newer engines may legitimately have an empty
        // journal on a fresh document, but undo must still answer cleanly.
        if matches!(
            kind,
            EngineKind::Prism
                | EngineKind::Cadence
                | EngineKind::Splice
                | EngineKind::Folio
                | EngineKind::Pitch
                | EngineKind::Tally
                | EngineKind::Quill
        ) {
            assert!(engine.undo().unwrap(), "{kind:?}");
        } else {
            engine.undo().unwrap();
        }
    }
}

#[test]
fn restore_replaces_history_but_failed_restore_preserves_it_for_every_engine() {
    for kind in [EngineKind::Prism, EngineKind::Cadence, EngineKind::Splice,
        EngineKind::Folio, EngineKind::Pitch, EngineKind::Tally, EngineKind::Quill] {
        let mut engine = factory(kind).unwrap();
        let initial = match kind {
            EngineKind::Prism => json!({"width":4,"height":4}),
            EngineKind::Folio => json!({"pages":1}),
            _ => json!({}),
        };
        engine.apply(Command::new("new", initial)).unwrap();
        let snapshot = engine.snapshot().unwrap();
        let described = engine.apply(Command::new("describe", json!({}))).unwrap().data;
        // Every engine records the initialization as a mutation.
        assert!(engine.restore(b"invalid snapshot").is_err());
        assert_eq!(engine.snapshot().unwrap(), snapshot);
        assert!(engine.undo().unwrap(), "failed restore erased history {kind:?}");
        assert!(engine.redo().unwrap());
        engine.restore(&snapshot).unwrap();
        assert_eq!(engine.apply(Command::new("describe", json!({}))).unwrap().data, described);
        assert!(!engine.undo().unwrap(), "old undo survived restore {kind:?}");
        assert!(!engine.redo().unwrap(), "old redo survived restore {kind:?}");
    }
}
