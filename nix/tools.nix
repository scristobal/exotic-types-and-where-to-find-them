# Every compiler the site quotes. `run` is a command that takes one file in the
# current directory and exits with 0 only if the compiler accepts it.
{ pkgs }:
let
  inherit (pkgs) lib fetchurl;

  rust = pkgs.rust-bin.stable."1.100.1".minimal;
  rustNightly = pkgs.rust-bin.nightly."2026-12-19".minimal;

  # ---- Flux: official dated release plus the exact nightly it was built with
  fluxRust = pkgs.rust-bin.nightly."2026-11-23".minimal.override {
    extensions = [ "rustc-dev" "llvm-tools" "rust-src" ];
  };
  flux = pkgs.stdenv.mkDerivation {
    pname = "flux";
    version = "2026-12-18";
    src = fetchurl {
      url = "https://github.com/flux-rs/flux/releases/download/nightly-2026-12-18/flux-x86_64-unknown-linux-gnu.tar.gz";
      hash = "sha256-wL9uDXk1rrib+EzmF67Ncgp4S7FzshDpjmufmOSeKmU=";
    };
    sourceRoot = ".";
    nativeBuildInputs = [ pkgs.autoPatchelfHook ];
    buildInputs = [ pkgs.stdenv.cc.cc.lib pkgs.gmp pkgs.zlib pkgs.ncurses pkgs.libffi ];
    autoPatchelfIgnoreMissingDeps = [ "librustc_driver-*.so" "libstd-*.so" ];
    dontStrip = true;
    installPhase = "cp -r sysroot $out";
  };
  # Flux finds its toolchain with `rustc +nightly-…`, which is rustup's syntax.
  # This accepts that and answers with the pinned toolchain.
  fluxRustc = pkgs.writeShellScriptBin "rustc" ''
    case "$1" in +*) shift ;; esac
    exec ${fluxRust}/bin/rustc "$@"
  '';

  # ---- par, compiled once so that samples need no cargo and no network
  par = import ./par.nix { inherit pkgs rust; };

  # Without its compiled files, Python compiles its library at every start, and in
  # the page that takes a minute.
  python = pkgs.python3Minimal.override { stripBytecode = false; };

  haskell = pkgs.haskellPackages.ghcWithPackages (p: [ p.liquidhaskell p.effectful ]);

  iron = fetchurl {
    url = "https://repo1.maven.org/maven2/io/github/iltotore/iron_3/3.4.1/iron_3-3.4.1.jar";
    hash = "sha256-4GyfbAQm2qpzUAUdrgU5XXOnUDui1PKgAEfjxRAGH04=";
  };

  npm = name: version: hash: pkgs.runCommand "${baseNameOf name}-${version}" {
    src = fetchurl { url = "https://registry.npmjs.org/${name}/-/${baseNameOf name}-${version}.tgz"; inherit hash; };
  } "mkdir -p $out/node_modules/${name} && tar xzf $src --strip-components=1 -C $out/node_modules/${name}";
  effect = npm "effect" "4.2.2" "sha512-iYBilUlMJY+NaRfUTB9XmljxG4Dm/q7NDTo6CP5qocYvB91+3XzcFtJnVxKHqU09HZ509TxPtQegXad6Uqnrpg==";
  effekt = npm "@effekt-lang/effekt" "0.90.0" "sha512-ac1M2vj7Ws7fUNkN086ykVCdcFUszhuQe1icOSqFNP9ZOwQ43ysn61bt2hlfQP51ioKLwNvBpzLyUt9XXKfTRg==";

  # Messages are passed on as they are, minus terminal colours, the path of the
  # temporary directory and lines matching `noise`. Compilers that take long to
  # start also have a `warm` version for the machines in the page: either `start`
  # keeps one loaded that reads file names (with `extra` after each of them), or
  # `script` runs it with something prepared.
  tool = id: { label, version, inputs ? [ ], script, noise ? null, library ? null, warm ? null }: let given = warm; in rec {
    inherit id label version library;
    run = wrap { inherit id inputs script noise; };
    go = program { inherit id inputs; compile = run; translate = dafnyToPython; };
    warm = if given == null then null else rec {
      start = if given ? start then pkgs.writeShellScript "warm-${id}" given.start else null;
      run = if given ? script then wrap { inherit id inputs noise; inherit (given) script; } else wrap {
        inherit id noise;
        script = ''
          mkdir -p out
          echo "$file${given.extra or ""}" >&3
          read -r code <&4
          cat /tmp/says
          exit "$code"
        '';
      };
      go = program {
        inherit id inputs;
        compile = run;
        translate = ''echo "$1|translate py --include-runtime --no-verify" >&3; read -r code <&4; [ "$code" = 0 ] || { cat /tmp/says; exit "$code"; }'';
      };
    };
  };
  wrap = { id, inputs ? [ ], script, noise }:
    pkgs.writeShellApplication {
      name = "exotic-${id}";
      runtimeInputs = [ pkgs.coreutils pkgs.gnused ] ++ inputs;
      excludeShellChecks = [ "SC2016" ];
      text = ''
        file=$1
        export LANG=C.UTF-8 NO_COLOR=1 TERM=dumb
        {
          ${script}
        } 2>&1 | sed -E -e 's/\x1b\[[0-9;]*m//g' -e "s|$PWD/||g" ${lib.optionalString (noise != null) "-e '/${noise}/d'"}
      '';
    };

  # `exotic-go-<id> build <file>`, then `exotic-go-<id> go <file>`, or both at
  # once with only the file. See run/default.nix.
  inherit (import ./run {
    inherit pkgs;
    have = {
      inherit rust rustNightly par haskell iron scala;
      rustFlux = fluxRust;
      ghc = haskell;
      tsc = "${pkgs.typescript}/bin/tsc";
      effect = "${effect}/node_modules";
      inherit (pkgs) esbuild ocaml oxcaml fstar swift gnat futhark idris2 agda koka;
      fstarOcaml = pkgs.ocaml-ng.ocamlPackages_5_4;
      swiftLibraries = pkgs.swift.swift;
      lean = pkgs.lean4;
      inherit python;
      jdk = pkgs.jdk25_headless;
      scalaJdk = pkgs.jdk21_headless;
    };
  }) programs;
  program = { id, inputs, compile, translate }: pkgs.writeShellScriptBin "exotic-go-${id}" ''
    export PATH=${lib.makeBinPath ([ pkgs.coreutils pkgs.gnused pkgs.findutils ] ++ inputs)}:$PATH LANG=C.UTF-8 NO_COLOR=1 TERM=dumb
    compile() { ${compile}/bin/exotic-${id} "$1" > said || { cat said; exit 1; }; }
    translate() { ${translate}; }
    case "$1" in
      build) shift; set -eo pipefail; : "$1"
        ${programs.${id}.build} ;;
      go) shift
        ${programs.${id}.go} ;;
      *) "$0" build "$1" && exec "$0" go "$1" ;;
    esac
  '';
  dafnyToPython = ''DOTNET_EnableWriteXorExecute=0 dafny translate py --include-runtime --no-verify "$1" > said || { cat said; exit 1; }'';

  # Only the quick compiler of the JVM, and one thread to clean up: that suits an
  # emulated computer.
  java = "-XX:TieredStopAtLevel=1 -XX:+UseSerialGC -XX:-UsePerfData -Xmx512m";
  warmJava = pkgs.runCommand "warm-java" { } "mkdir $out; ${pkgs.jdk25_headless}/bin/javac --release 21 -d $out ${./emulator/warm}/Warm.java";
  scala = pkgs.scala_3.bare;
  warmScala = ''
    exec ${pkgs.jdk21_headless}/bin/java ${java} -cp ${warmJava}:${scala}/lib/scala.jar:${scala}/lib/with_compiler.jar \
      -Dscala.expandjavacp=true -Dscala.usejavacp=true -Dscala.home=${scala} Warm scalac -color never -d out
  '';
  sdk = "${pkgs.dotnet-sdk_8.unwrapped}/share/dotnet";
  warmDotnet = pkgs.runCommand "warm-dotnet" { } ''
    mkdir $out; export HOME=$TMPDIR
    ${sdk}/dotnet exec ${sdk}/sdk/*/Roslyn/bincore/csc.dll -nologo -nullable:enable -out:$out/Warm.dll \
      $(for f in System.Runtime System.Console System.Private.CoreLib System.Runtime.Loader System.Collections System.Threading; do echo -r:$(echo ${sdk}/shared/Microsoft.NETCore.App/*/$f.dll); done) ${./emulator/warm/Warm.cs}
  '';
  # Koka only reuses a compiled library in the folder where it was made, which is
  # /tmp/job in the machines, and if it is newer than its source.
  kokaLibrary = pkgs.runCommand "koka-library" { nativeBuildInputs = [ pkgs.koka ]; } ''
    mkdir /tmp/job; cd /tmp/job
    compile() { echo "pub fun main() { println(\"$1\") }" > $1.kk; koka --library --console=raw --builddir=/tmp/koka $1.kk; rm $1.kk; }
    compile first
    find /tmp/koka -exec touch -d @86400 {} +
    compile second | tee log
    [ "$(grep -c '^check' log)" = 1 ]
    # And once more in JavaScript, which is how the machines run a program.
    program() { echo "pub fun main() { println(\"$1\") }" > $1.kk; koka --target=jsnode --console=raw --builddir=/tmp/koka $1.kk; rm $1.kk; }
    program third
    find /tmp/koka -exec touch -d @86400 {} +
    program fourth | tee log
    [ "$(grep -c '^check' log)" -le 2 ]
    rm /tmp/koka/*/*/*{first,second,third,fourth}*
    cp -r /tmp/koka $out
  '';
  rustc = toolchain: flags: ''
    ${toolchain}/bin/rustc --edition 2024 --crate-type lib --emit=metadata -Adead_code -Aunused ${flags} "$file"
  '';
in
lib.mapAttrs tool {
  rustc = { label = "rustc"; version = "1.100.1"; script = rustc rust ""; };
  rustc-nightly = { label = "rustc nightly"; version = "1.103.0-nightly (2026-12-18)"; script = rustc rustNightly ""; };
  rustc-par = {
    label = "rustc"; version = "1.100.1, par ${par.version}";
    script = rustc rust "-L dependency=${par} --extern par=\"$(echo ${par}/libpar-*.rlib)\" --extern futures=\"$(echo ${par}/libfutures-*.rlib)\"";
  };
  flux = {
    label = "Flux"; inherit (flux) version;
    inputs = [ flux fluxRustc ];
    script = ''FLUX_SYSROOT=${flux} flux --edition 2024 --crate-type=lib -Adead_code "$file"'';
  };
  ghc = {
    label = "GHC"; inherit (pkgs.haskellPackages.ghc) version;
    inputs = [ haskell ];
    script = ''ghc -v0 -fno-code -Werror=incomplete-patterns "$file"'';
  };
  liquid-haskell = {
    label = "Liquid Haskell"; inherit (pkgs.haskellPackages.liquidhaskell) version;
    inputs = [ haskell pkgs.z3 ];
    # It only checks. How a program runs is in run/default.nix.
    script = ''ghc -v1 -fforce-recomp -no-link "$file"'';
  };
  ocaml = {
    label = "ocamlc"; inherit (pkgs.ocaml) version;
    inputs = [ pkgs.ocaml ];
    script = ''ocamlc -w +8 -warn-error +8 -c "$file"'';
  };
  oxcaml = {
    label = "OxCaml"; inherit (pkgs.oxcaml) version;
    inputs = [ pkgs.oxcaml ];
    script = ''ocamlc -c "$file"'';
  };
  scalac = {
    label = "scalac"; inherit (pkgs.scala_3) version;
    inputs = [ pkgs.scala_3 ];
    script = ''mkdir -p out && scalac -color never -d out "$file"'';
    warm.start = warmScala;
  };
  scalac-iron = {
    label = "scalac"; version = "${pkgs.scala_3.version}, Iron 3.4.1";
    inputs = [ pkgs.scala_3 ];
    script = ''mkdir -p out && scalac -color never -classpath ${iron} -d out "$file"'';
    warm = { start = warmScala; extra = " -classpath ${iron}"; };
  };
  tsc = {
    label = "tsc"; inherit (pkgs.typescript) version;
    inputs = [ pkgs.typescript ];
    # Without this, a file that imports nothing shares its names with the browser's.
    script = ''tsc --strict --noEmit --moduleDetection force "$file"'';
  };
  tsc-effect = {
    label = "tsc"; version = "${pkgs.typescript.version}, Effect 4.2.2";
    inputs = [ pkgs.typescript ];
    library = "${effect}/node_modules";
    script = ''
      ln -sfn ${effect}/node_modules node_modules
      tsc --strict --noEmit --skipLibCheck --target es2022 --module nodenext "$file"
    '';
  };
  swiftc = {
    label = "swiftc"; inherit (pkgs.swift) version;
    inputs = [ pkgs.swift ];
    script = ''swiftc -module-cache-path "$PWD/cache" -parse-as-library -emit-sil -o /dev/null "$file"'';
  };
  lean = { label = "Lean"; inherit (pkgs.lean4) version; inputs = [ pkgs.lean4 ]; script = ''lean "$file"''; };
  idris2 = { label = "Idris 2"; inherit (pkgs.idris2) version; inputs = [ pkgs.idris2 ]; script = ''idris2 --no-color --check "$file"''; noise = "^[0-9]+.[0-9]+: Building"; };
  agda = { label = "Agda"; inherit (pkgs.agda) version; inputs = [ pkgs.agda ]; script = ''agda "$file"''; };
  fstar = { label = "F*"; inherit (pkgs.fstar) version; inputs = [ pkgs.fstar ]; script = ''fstar.exe --cache_checked_modules "$file"''; };
  dafny = {
    label = "Dafny"; inherit (pkgs.dafny) version;
    inputs = [ pkgs.dafny ];
    script = ''DOTNET_EnableWriteXorExecute=0 dafny verify "$file"'';
    # The last line of its start script runs it, and the rest sets it up.
    warm.start = ''
      eval "$(sed '$d' ${pkgs.dafny}/bin/dafny | grep -v '^#!')"
      export DOTNET_EnableWriteXorExecute=0
      exec ${pkgs.dotnet-runtime_8.unwrapped}/share/dotnet/dotnet exec --depsfile ${pkgs.dafny}/lib/Dafny/Dafny.deps.json \
        --runtimeconfig ${pkgs.dafny}/lib/Dafny/Dafny.runtimeconfig.json ${warmDotnet}/Warm.dll ${pkgs.dafny}/lib/Dafny/Dafny.dll verify
    '';
  };
  gnat = { label = "GNAT"; inherit (pkgs.gnat) version; inputs = [ pkgs.gnat ]; script = ''gcc -c -gnatwe "$file"''; };
  pyright = {
    label = "Pyright"; inherit (pkgs.pyright) version;
    inputs = [ pkgs.pyright ];
    script = ''pyright "$file"'';
    warm.start = "exec ${pkgs.nodejs}/bin/node ${./emulator/warm/pyright.js} ${pkgs.pyright}/lib/pyright";
  };
  futhark = { label = "Futhark"; inherit (pkgs.futhark) version; inputs = [ pkgs.futhark ]; script = ''futhark check "$file"''; };
  koka = {
    label = "Koka"; inherit (pkgs.koka) version;
    inputs = [ pkgs.koka pkgs.stdenv.cc ];
    script = ''koka --library --verbose=0 --console=raw "$file"'';
    # Koka compiles its standard library again in every new folder.
    warm.script = ''
      [ -e /tmp/koka ] || { cp -r --no-preserve=mode ${kokaLibrary} /tmp/koka; find /tmp/koka -exec touch -d @86400 {} +; }
      koka --library --verbose=0 --console=raw --builddir=/tmp/koka "$file"
    '';
  };
  javac = { label = "javac"; inherit (pkgs.jdk25_headless) version; inputs = [ pkgs.jdk25_headless ]; script = ''javac -d out "$file"''; warm.start = "exec ${pkgs.jdk25_headless}/bin/java ${java} -cp ${warmJava} Warm javac -d out"; };
  effekt = {
    label = "Effekt"; version = "0.90.0";
    noise = "^WARNING: .*(sun.misc.Unsafe|scala.runtime.LazyVals)";
    inputs = [ pkgs.jdk25_headless pkgs.nodejs ];
    script = ''java -Xss32m -jar ${effekt}/node_modules/@effekt-lang/effekt/bin/effekt --compile "$file"'';
    warm.start = "exec ${pkgs.jdk25_headless}/bin/java ${java} -Xss32m -cp ${warmJava}:${effekt}/node_modules/@effekt-lang/effekt/bin/effekt Warm effekt --no-exit-on-error --compile";
  };
}
