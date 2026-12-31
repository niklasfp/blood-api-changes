#!/bin/sh
# Refresh blood_syntax/ from a Blood checkout: ./vendor.sh ~/src/blood v0.0.28
# Copies the compiler's own lexer and parser, renamed out of the reserved `blood` namespace.
# blood_syntax/support.blood is ours: the few types and helpers they take from the rest of the compiler.
set -eu
repo=$1 tag=$2 to=$(dirname "$0")/blood_syntax
rm -rf "$to/parse" "$to/parse.blood" "$to/parse_foreign.blood" "$to/surface.blood" "$to/surface"
mkdir -p "$to"
git -C "$repo" ls-tree -r --name-only "$tag" compiler/syntax/surface.blood compiler/syntax/surface compiler/syntax/parse.blood compiler/syntax/parse_foreign.blood compiler/syntax/parse |
  grep -v '_tests\.blood$' | while read -r f; do
    out=$to/${f#compiler/syntax/}
    mkdir -p "$(dirname "$out")"
    { echo "// From $f in Blood $tag. (c) 2026 Anomaly, MIT. Do not edit; see vendor.sh."
      git -C "$repo" show "$tag:$f" | sed -E 's/^namespace blood;?$/namespace blood_syntax/; s/\bblood\.codec\.integer_magnitude_limit/blood_syntax.codec_magnitude_limit/g; s/\bblood\.codec\./blood_syntax./g; s/\bblood\.([a-zA-Z])/blood_syntax.\1/g'; } > "$out"
done
echo "$tag" > "$to/VERSION"
git -C "$repo" show "$tag:LICENSE" > "$to/LICENSE"
