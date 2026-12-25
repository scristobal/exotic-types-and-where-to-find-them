window.STORY = {
  "after": "use std::marker::PhantomData;\n\n#[derive(Clone, Copy, Debug)]\nenum Animal { Tapir, Okapi, Penguin }\nuse Animal::*;\n\nstruct Insulin { units: u32 }\n\nstruct Open;\nstruct Closed;\nstruct Gate<State> { state: PhantomData<State> }\n\nfn closed_gate() -> Gate<Closed> {\n    Gate { state: PhantomData }\n}\nfn open(_: Gate<Closed>) -> Gate<Open> {\n    Gate { state: PhantomData }\n}\nfn close(_: Gate<Open>) -> Gate<Closed> {\n    Gate { state: PhantomData }\n}\n\n// The tapir is diabetic, so it has to eat first.\nfn feeding_order() -> impl Iterator<Item = Animal> {\n    [Tapir, Okapi, Penguin].into_iter()\n}\n\nfn inject(dose: Insulin) {\n    println!(\"22:05  Tapir gets {} units of insulin\", dose.units);\n}\n\nfn walk_in(_: &Gate<Open>) {\n    println!(\"22:10  Keeper walks in through the open gate\");\n}\n\nfn evacuate() -> ! {\n    println!(\"23:30  Smoke alarm! Everybody out\");\n    std::process::exit(0)\n}\n\n#[flux::sig(fn(served: u32, eaten: u32{eaten <= served}) -> u32)]\nfn leftovers(served: u32, eaten: u32) -> u32 {\n    served - eaten\n}\n\nfn main() {\n    let order = feeding_order();\n    for animal in order {\n        println!(\"22:00  Next to eat: {animal:?}\");\n    }\n\n    let dose = Insulin { units: 4 };\n    inject(dose);\n\n    let gate = open(closed_gate());\n    walk_in(&gate);\n    close(gate);\n\n    println!(\"23:00  Leftovers: {} g\", leftovers(250, 200));\n\n    let smoke = true;\n    if smoke {\n        evacuate();\n    }\n    println!(\"23:31  Keeper sits down for a coffee\");\n}\n",
  "before": "#[derive(Clone, Copy, Debug)]\nenum Animal { Tapir, Okapi, Penguin }\nuse Animal::*;\n\n#[derive(Clone, Copy)]\nstruct Insulin { units: u32 }\n\nstruct Gate { open: bool }\n\n// The tapir is diabetic, so it has to eat first.\nfn feeding_order() -> Vec<Animal> {\n    vec![Tapir, Okapi, Penguin]\n}\n\nfn inject(dose: Insulin) {\n    println!(\"22:05  Tapir gets {} units of insulin\", dose.units);\n}\n\nfn walk_in(gate: &Gate) {\n    println!(\"22:10  Keeper walks in, gate open: {}\", gate.open);\n}\n\nfn evacuate() {\n    println!(\"23:30  Smoke alarm! Everybody out\");\n}\n\nfn leftovers(served: u32, eaten: u32) -> u32 {\n    served - eaten\n}\n\nfn main() {\n    let mut order = feeding_order();\n    order.sort_by_key(|animal| format!(\"{animal:?}\"));\n    println!(\"22:00  Feeding order: {order:?}\");\n\n    let dose = Insulin { units: 4 };\n    inject(dose);\n    inject(dose);\n\n    let mut gate = Gate { open: false };\n    walk_in(&gate);\n    gate.open = true;\n\n    println!(\"23:00  Leftovers: {} g\", leftovers(200, 250));\n\n    let smoke = true;\n    if smoke {\n        evacuate();\n    }\n    println!(\"23:31  Keeper sits down for a coffee\");\n    println!(\"06:00  Shift over, gate open: {}\", gate.open);\n}\n",
  "bugs": [
    {
      "find": "    let order = feeding_order();\n",
      "plant": "    let mut order = feeding_order();\n    «order.sort_by_key(|animal| format!(\"{animal:?}\"));»\n",
      "spot": "    order.sort_by_key(|animal| format!(\"{animal:?}\"));",
      "type": "existential",
      "says": "error[E0599]: no method named `sort_by_key` found for opaque type `impl std::iter::Iterator<Item = Animal>` in the current scope\n  --> night.rs:48:11\n   |\n48 |     order.sort_by_key(|animal| format!(\"{animal:?}\"));\n   |           ^^^^^^^^^^^\n   |\nhelp: there is a method `is_sorted_by_key` with a similar name\n   |\n48 -     order.sort_by_key(|animal| format!(\"{animal:?}\"));\n48 +     order.is_sorted_by_key(|animal| format!(\"{animal:?}\"));\n   |\n\nerror: aborting due to 1 previous error\n\nFor more information about this error, try `rustc --explain E0599`.\nError: process exited unsuccessfully: exit status: 1\n"
    },
    {
      "find": "    inject(dose);\n",
      "plant": "    inject(dose);\n    «inject(dose)»;\n",
      "spot": "    inject(dose);\n    inject(dose);",
      "type": "affine",
      "says": "error[E0382]: use of moved value: `dose`\n  --> night.rs:54:12\n   |\n52 |     let dose = Insulin { units: 4 };\n   |         ---- move occurs because `dose` has type `Insulin`, which does not implement the `Copy` trait\n53 |     inject(dose);\n   |            ---- value moved here\n54 |     inject(dose);\n   |            ^^^^ value used here after move\n   |\nnote: consider changing this parameter type in function `inject` to borrow instead if owning the value isn't necessary\n  --> night.rs:28:17\n   |\n28 | fn inject(dose: Insulin) {\n   |    ------       ^^^^^^^ this parameter takes ownership of the value\n   |    |\n   |    in this function\nnote: if `Insulin` implemented `Clone`, you could clone the value\n  --> night.rs:7:1\n   |\n 7 | struct Insulin { units: u32 }\n   | ^^^^^^^^^^^^^^ consider implementing `Clone` for this type\n...\n53 |     inject(dose);\n   |            ---- you could clone this value\n\nerror: aborting due to 1 previous error\n\nFor more information about this error, try `rustc --explain E0382`.\nError: process exited unsuccessfully: exit status: 1\n"
    },
    {
      "find": "    let gate = open(closed_gate());\n    walk_in(&gate);\n    close(gate);\n",
      "plant": "    let gate = closed_gate();\n    «walk_in(&gate)»;\n    close(open(gate));\n",
      "spot": "    let mut gate = Gate { open: false };\n    walk_in(&gate);",
      "type": "phantom",
      "says": "error[E0308]: mismatched types\n  --> night.rs:56:13\n   |\n56 |     walk_in(&gate);\n   |     ------- ^^^^^ expected `&Gate<Open>`, found `&Gate<Closed>`\n   |     |\n   |     arguments to this function are incorrect\n   |\n   = note: expected reference `&Gate<Open>`\n              found reference `&Gate<Closed>`\nnote: function defined here\n  --> night.rs:32:4\n   |\n32 | fn walk_in(_: &Gate<Open>) {\n   |    ^^^^^^^ --------------\n\nerror: aborting due to 1 previous error\n\nFor more information about this error, try `rustc --explain E0308`.\nError: process exited unsuccessfully: exit status: 1\n"
    },
    {
      "find": "leftovers(250, 200)",
      "plant": "«leftovers(200, 250)»",
      "spot": "leftovers(200, 250)",
      "type": "refinement",
      "says": "error[E0999]: refinement type error\n  --> night.rs:59:40\n   |\n59 |     println!(\"23:00  Leftovers: {} g\", leftovers(200, 250));\n   |                                        ^^^^^^^^^^^^^^^^^^^ a precondition cannot be proved\n   |\nnote: this is the condition that cannot be proved\n  --> night.rs:41:40\n   |\n41 | #[flux::sig(fn(served: u32, eaten: u32{eaten <= served}) -> u32)]\n   |                                        ^^^^^^^^^^^^^^^\n\nerror: aborting due to 1 previous error\n\nError: process exited unsuccessfully: exit status: 1\n"
    },
    {
      "find": "    std::process::exit(0)\n",
      "mark": "-> !",
      "plant": "",
      "spot": "fn evacuate() {\n    println!(\"23:30  Smoke alarm! Everybody out\");\n}",
      "type": "never",
      "says": "error[E0308]: mismatched types\n  --> night.rs:36:18\n   |\n36 | fn evacuate() -> ! {\n   |    --------      ^ expected `!`, found `()`\n   |    |\n   |    implicitly returns `()` as its body has no tail or `return` expression\n   |\n   = note:   expected type `!`\n           found unit type `()`\n\nerror: aborting due to 1 previous error\n\nFor more information about this error, try `rustc --explain E0308`.\nError: process exited unsuccessfully: exit status: 1\n"
    },
    {
      "escapes": true,
      "find": "    close(gate);\n",
      "plant": "",
      "spot": "    println!(\"06:00  Shift over, gate open: {}\", gate.open);",
      "type": "linear",
      "says": "summary. 11 functions processed: 11 checked; 0 trusted; 0 ignored. 1 constraints solved. Finished in 116.89ms\n"
    }
  ],
  "label": "Flux",
  "version": "2026-12-18",
  "beforeLog": "22:00  Feeding order: [Okapi, Penguin, Tapir]\n22:05  Tapir gets 4 units of insulin\n22:05  Tapir gets 4 units of insulin\n22:10  Keeper walks in, gate open: false\n23:00  Leftovers: 4294967246 g\n23:30  Smoke alarm! Everybody out\n23:31  Keeper sits down for a coffee\n06:00  Shift over, gate open: true\n",
  "afterLog": "22:00  Next to eat: Tapir\n22:00  Next to eat: Okapi\n22:00  Next to eat: Penguin\n22:05  Tapir gets 4 units of insulin\n22:10  Keeper walks in through the open gate\n23:00  Leftovers: 50 g\n23:30  Smoke alarm! Everybody out\n",
  "linear": {
    "broken": "{-# LANGUAGE LinearTypes, GADTs, DataKinds #-}\nmodule Gate where\n\ndata State = Open | Closed\n\ndata Gate (s :: State) where\n  Shut  :: Gate 'Closed\n  Ajar  :: Gate 'Open\n\nopen :: Gate 'Closed %1 -> Gate 'Open\nopen Shut = Ajar\n\nclose :: Gate 'Open %1 -> Gate 'Closed\nclose Ajar = Shut\n\nshift :: Gate 'Closed %1 -> ()\nshift gate = goHome («open gate»)\n\ngoHome :: Gate 'Open -> ()\ngoHome _ = ()",
    "file": "Gate.hs",
    "fixed": "{-# LANGUAGE LinearTypes, GADTs, DataKinds #-}\nmodule Gate where\n\ndata State = Open | Closed\n\ndata Gate (s :: State) where\n  Shut  :: Gate 'Closed\n  Ajar  :: Gate 'Open\n\nopen :: Gate 'Closed %1 -> Gate 'Open\nopen Shut = Ajar\n\nclose :: Gate 'Open %1 -> Gate 'Closed\nclose Ajar = Shut\n\nshift :: Gate 'Closed %1 -> ()\nshift gate = goHome (close (open gate))\n\ngoHome :: Gate 'Closed %1 -> ()\ngoHome Shut = ()",
    "id": "linear",
    "label": "GHC",
    "lang": "Haskell",
    "tool": "ghc",
    "version": "9.12.4.20261102",
    "says": "Gate.hs:17:7: error: [GHC-18872]\n    • Couldn't match type ‘Many’ with ‘One’\n        arising from multiplicity of ‘gate’\n    • In an equation for ‘shift’: shift gate = goHome (open gate)\n   |\n17 | shift gate = goHome (open gate)\n   |       ^^^^\n\n"
  }
}
;
