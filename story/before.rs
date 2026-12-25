#[derive(Clone, Copy, Debug)]
enum Animal { Tapir, Okapi, Penguin }
use Animal::*;

#[derive(Clone, Copy)]
struct Insulin { units: u32 }

struct Gate { open: bool }

// The tapir is diabetic, so it has to eat first.
fn feeding_order() -> Vec<Animal> {
    vec![Tapir, Okapi, Penguin]
}

fn inject(dose: Insulin) {
    println!("22:05  Tapir gets {} units of insulin", dose.units);
}

fn walk_in(gate: &Gate) {
    println!("22:10  Keeper walks in, gate open: {}", gate.open);
}

fn evacuate() {
    println!("23:30  Smoke alarm! Everybody out");
}

fn leftovers(served: u32, eaten: u32) -> u32 {
    served - eaten
}

fn main() {
    let mut order = feeding_order();
    order.sort_by_key(|animal| format!("{animal:?}"));
    println!("22:00  Feeding order: {order:?}");

    let dose = Insulin { units: 4 };
    inject(dose);
    inject(dose);

    let mut gate = Gate { open: false };
    walk_in(&gate);
    gate.open = true;

    println!("23:00  Leftovers: {} g", leftovers(200, 250));

    let smoke = true;
    if smoke {
        evacuate();
    }
    println!("23:31  Keeper sits down for a coffee");
    println!("06:00  Shift over, gate open: {}", gate.open);
}
