"use strict";
/* How the types relate, and where each one sits on the family tree (percent). */
const KIN = [
  ["refinement", "pattern", "Both cut a type down to fewer values. A refinement is checked by a solver. A pattern type only tells the compiler which bits never occur."],
  ["refinement", "dependent", "With refinements, a solver looks for the proof. With dependent types you can state anything, but you may have to prove it yourself."],
  ["refinement", "quotient", "Opposites. A refinement removes values. A quotient keeps them all and declares some of them equal."],
  ["pattern", "literal", "A pattern can allow a range of values. A literal type allows exactly one."],
  ["literal", "never", "One value and no values. Take every case out of a union of literals and never is what's left."],
  ["never", "gadt", "When a GADT rules a constructor out, that case is as impossible as a value of never."],
  ["dependent", "gadt", "A GADT's type depends on which constructor you used. A dependent type can depend on any value."],
  ["dependent", "existential", "“Some type, and a value of it” is a pair. Dependent types can write that pair down directly."],
  ["gadt", "phantom", "Both label a type with extra information. A phantom label is only a promise. A GADT's label can be learned back by matching."],
  ["phantom", "affine", "A state label is only safe if the old value is gone. Moving it, as affine types do, is what makes typestate work."],
  ["affine", "linear", "Both forbid using a value twice. Only linear types also forbid forgetting it."],
  ["linear", "uniqueness", "Linear promises that you'll use it once from now on. Unique promises that nobody else is holding on to it."],
  ["phantom", "session", "A session is typestate for a conversation: the channel's type says which message comes next."],
  ["linear", "session", "Each step of a session may be used once. With linear types you also can't walk out halfway."],
  ["uniqueness", "effect", "Two ways to do I/O in a pure language. Clean passes a unique World around. Koka writes the effect in the type."],
];
const SPOTS = {
  pattern: [8, 16], refinement: [25, 16], dependent: [42, 16], existential: [59, 16], effect: [76, 16], uniqueness: [93, 16],
  literal: [8, 50], quotient: [25, 50], gadt: [42, 50], phantom: [59, 50], affine: [76, 50], linear: [93, 50],
  never: [25, 84], session: [76, 84],
};
const kinOf = (id) => KIN.filter((k) => k[0] === id || k[1] === id).map(([a, b, how]) => [a === id ? b : a, how]);
