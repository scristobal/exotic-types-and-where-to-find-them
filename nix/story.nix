# The night shift: one program with six bugs in it. This proves the claims v5
# makes: the plain version compiles and runs with all six, the typed version is
# accepted, and putting a bug back gets it rejected (or not, if it "escapes").
{ pkgs, tools, rust, linear, dir }:
let
  inherit (pkgs) lib;
  plain = lib.replaceStrings [ "«" "»" ] [ "" "" ];
  before = builtins.readFile (dir + "/before.rs");
  after = builtins.readFile (dir + "/after.rs");
  bugs = lib.importJSON (dir + "/bugs.json");

  # Fails unless `find` is there exactly once.
  swap = find: to: text:
    let parts = lib.splitString find text; in
    if lib.length parts == 2 then lib.concatStringsSep to parts else throw "story: expected one match for: ${find}";

  planted = b: swap b.find (plain b.plant) after;
  flux = "exotic-${tools.flux.id}";

  night = pkgs.runCommand "story-night"
    {
      inherit before after;
      passAsFile = [ "before" "after" ];
      nativeBuildInputs = [ tools.flux.run rust pkgs.stdenv.cc ];
    } ''
    export HOME=$TMPDIR
    mkdir $out
    cp $beforePath before.rs
    cp $afterPath night.rs
    ${flux} night.rs || { echo "the typed program was rejected"; exit 1; }
    # Only Flux knows its own attribute, so leave that line out to run it.
    grep -v 'flux::sig' night.rs > after.rs
    for v in before after; do
      rustc --edition 2024 -O $v.rs -o $v
      ./$v > $out/$v.log
    done
  '';

  check = b: pkgs.runCommand "story-${b.type}"
    {
      source = planted b;
      spot = lib.seq (swap b.spot "" before) b.type;
      passAsFile = [ "source" ];
      nativeBuildInputs = [ tools.flux.run ];
    } ''
    export HOME=$TMPDIR
    mkdir $out
    cp $sourcePath night.rs
    ${flux} night.rs > $out/broken.log 2>&1 && ok=1 || ok=0
    if [ $ok != ${if b.escapes or false then "1" else "0"} ]; then echo "$spot: Flux gave the wrong answer"; cat $out/broken.log; exit 1; fi
  '';
in
{
  checks = { story-night = night; } // lib.listToAttrs (map (b: lib.nameValuePair "story-${b.type}" (check b)) bugs);
  json = pkgs.runCommand "story.json"
    {
      nativeBuildInputs = [ pkgs.jq ];
      story = builtins.toJSON { inherit before after bugs; label = tools.flux.label; version = tools.flux.version; };
      passAsFile = [ "story" ];
    } ''
    jq --rawfile beforeLog ${night}/before.log --rawfile afterLog ${night}/after.log --slurpfile linear ${linear} \
      ${lib.concatMapStringsSep " " (b: "--rawfile ${b.type}_says ${check b}/broken.log") bugs} \
      '. + {beforeLog: $beforeLog, afterLog: $afterLog, linear: $linear[0][0]} | .bugs |= map(. + {says: $ARGS.named[.type + "_says"]})' $storyPath > $out
  '';
}
