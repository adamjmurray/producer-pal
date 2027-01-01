# Local model builds

How to rebuild a local model that a recorded run used and that can't be
downloaded ready-made. The index is [README.md](README.md).

## Qwen 4 35B-A3B, 8-bit MLX, on Ollama (run 50)

`qwen4-35b-a3b-8bit` is the first local Qwen 4 setup that lost no tool calls.
Unsloth GGUF, Unsloth MLX and LM Studio MLX each lost some. It is also the least
compressed version that fits beside Live in 128 GB: about 60 GB, against 113.7
GB at full size.

Built on Dec 28, 2026 with Ollama 0.40.25. Ollama had no ready-made 8-bit MLX
build, so this one combines two:

- **From an 8-bit conversion of Qwen's official weights:** everything except the
  attention weights below. The expert layers and the n-gram lookup table are
  8-bit here and 4-bit in Ollama's own `nvfp4` build.
- **From Ollama's `nvfp4` build:** 40 attention weights at full precision
  (BF16). Ollama's converter keeps these at BF16 for `nvfp4` but drops them to
  8-bit for `mxfp8`.

### 1. Get both sources

113.7 GB and 35.9 GB.

```bash
hf download Qwen/Qwen4-35B-A3B --revision c93e56b88723044caa5fb44d752795e41f7a0cc8
ollama pull qwen4:35b-a3b-nvfp4
```

### 2. Convert to 8-bit

`mxfp8`, because Ollama has Qwen 4-specific code for it. Save this as
`Modelfile`:

```
FROM <path to the downloaded snapshot folder>
RENDERER qwen4
PARSER qwen4
PARAMETER temperature 1
PARAMETER top_k 20
PARAMETER top_p 0.95
```

```bash
ollama create qwen4-35b-a3b-mxfp8 -f Modelfile -q mxfp8
```

### 3. Put the attention weights back to BF16

Ollama stores each weight as its own file, and a manifest lists them. So this
only writes a new manifest that points at the other build's files; nothing is
converted again.

The 40 weights are `q_proj`, `k_proj`, `v_proj` and `indexer.index_qk_proj` in
the 10 layers that have `self_attn`. Run this with `WRITE=1` to create the
model. Without it, the script only prints the id.

```python
import hashlib, json, os, re

ROOT = os.path.expanduser("~/.ollama/models/")
LIB = ROOT + "manifests-v2/ollama.com/library/"
ATTN = re.compile(r"model\.language_model\.layers\.\d+\.self_attn\.(q_proj|k_proj|v_proj|indexer\.index_qk_proj)\.weight")

def manifest(path):
    return json.load(open(LIB + path))

bf16 = {l["name"]: l for l in manifest("qwen4/35b-a3b-nvfp4")["layers"] if ATTN.fullmatch(l.get("name", ""))}
base = manifest("qwen4-35b-a3b-mxfp8/latest")
base["layers"] = [bf16.get(l.get("name"), l) for l in base["layers"]]
assert len(bf16) == 40

raw = json.dumps(base, separators=(",", ":")).encode()
digest = hashlib.sha256(raw).hexdigest()
print(digest[:12])  # e02ba124fd37
if os.environ.get("WRITE"):
    open(f"{ROOT}blobs/sha256-{digest}", "wb").write(raw)
    os.makedirs(LIB + "qwen4-35b-a3b-8bit", exist_ok=True)
    os.symlink(f"../../../../blobs/sha256-{digest}", LIB + "qwen4-35b-a3b-8bit/latest")
```

This relies on how Ollama lays out its files, which a later version could
change. A different Ollama version may also convert differently and give another
id.

### What was checked

- All 40 swapped weights are byte-identical to Qwen's originals.
- The draft layer (`mtp.*`, used only for speed) was left alone. Ollama's
  `nvfp4` build ships a different version of it that doesn't match Qwen's.
- The script gives the same id as the model run 50 used, `e02ba124fd37`.
- It loads at 128K context, using 59 GB at first and up to 76 GB after a batch
  of evals.

### Running it

Quit the Ollama app first, since it uses the same port. Then start the server
with:

```bash
OLLAMA_CONTEXT_LENGTH=131072 OLLAMA_NUM_PARALLEL=1 OLLAMA_KV_CACHE_DISK_SIZE=20GiB ollama serve
```

Without the cache limit, the disk cache reached 236 GB. Add `OLLAMA_DEBUG=2` to
log the raw tool calls, for checking that none were lost.

```bash
scripts/eval -a -r 3 -m local/qwen4-35b-a3b-8bit -b http://localhost:11434/v1 --decider jev -u --save-passing
```

### Known Ollama parser bugs

None showed up in our scenarios:

- `<x=1>` in an argument is rewritten.
- Text containing `</parameter></function>` is cut off.
- An argument that is exactly `null` arrives empty.
