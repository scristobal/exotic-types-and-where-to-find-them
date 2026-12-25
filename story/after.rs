use std::marker::PhantomData;

#[derive(Clone, Copy, Debug)]
enum Animal { Tapir, Okapi, Penguin }
use Animal::*;

struct Insulin { units: u32 }

struct Open;
struct Closed;
struct Gate<State> { state: PhantomData<State> }

fn closed_gate() -> Gate<Closed> {
    Gate { state: PhantomData }
}
fn open(_: Gate<Closed>) -> Gate<Open> {
    Gate { state: PhantomData }
}
fn close(_: Gate<Open>) -> Gate<Closed> {
    Gate { state: PhantomData }
}

// The tapir is diabetic, so it has to eat first.
fn feeding_order() -> impl Iterator<Item = Animal> {
    [Tapir, Okapi, Penguin].into_iter()
}

fn inject(dose: Insulin) {
    println!("22:05  Tapir gets {} units of insulin", dose.units);
}

fn walk_in(_: &Gate<Open>) {
    println!("22:10  Keeper walks in through the open gate");
}

fn evacuate() -> ! {
    println!("23:30  Smoke alarm! Everybody out");
    std::process::exit(0)
}

#[flux::sig(fn(served: u32, eaten: u32{eaten <= served}) -> u32)]
fn leftovers(served: u32, eaten: u32) -> u32 {
    served - eaten
}

fn main() {
    let order = feeding_order();
    for animal in order {
        println!("22:00  Next to eat: {animal:?}");
    }

    let dose = Insulin { units: 4 };
    inject(dose);

    let gate = open(closed_gate());
    walk_in(&gate);
    close(gate);

    println!("23:00  Leftovers: {} g", leftovers(250, 200));

    let smoke = true;
    if smoke {
        evacuate();
    }
    println!("23:31  Keeper sits down for a coffee");
}
