# The Works · 4K yard lightmaps

This is a manual L4 job. Starting a GPU runtime and running the bake uses Colab compute units. No cloud run has been made. The included preview was baked on the Mac in Blender 5.3 with Cycles CPU, 256 px per tile and four samples.

Put **Works-4K-Colab.zip** in the root of My Drive. In a Colab runtime with an L4 and Blender's **bpy** module or Blender executable available, run the cell below. The existing fleet-render environment is suitable. If the Blender executable lives outside PATH, set `blender` to its full path. The script requires the bundled glTF importer, Cycles and NumPy. It checks OptiX first and CUDA second, and stops if neither can see a GPU.

```python
from google.colab import drive
from pathlib import Path
import hashlib, importlib.util, json, shutil, subprocess, sys, tempfile, zipfile
drive.mount('/content/drive')
root = Path('/content/drive/MyDrive')
work = Path(tempfile.mkdtemp(prefix='works-', dir='/content'))
with zipfile.ZipFile(root / 'Works-4K-Colab.zip') as z:
    z.extractall(work)
preview = json.loads((work / 'preview/bake.json').read_text())
assert hashlib.sha256((work / 'Works.glb').read_bytes()).hexdigest() == preview['sourceSHA256']
blender = shutil.which('blender')
if blender:
    cmd = [blender, '-b', '--factory-startup', '--python-exit-code', '1', '--python', 'bake-yard.py', '--']
else:
    assert importlib.util.find_spec('bpy'), 'Use a runtime with Blender or bpy available'
    cmd = [sys.executable, 'bake-yard.py', '--']
subprocess.run(cmd + ['--gpu', '--resolution', '4096', '--samples', '64',
                      '--input', 'Works.glb', '--out', 'lightmaps'], cwd=work, check=True)
result = json.loads((work / 'lightmaps/bake.json').read_text())
assert result['sourceSHA256'] == preview['sourceSHA256'] and len(result['tiles']) == 5
for tile in result['tiles']:
    data = (work / 'lightmaps' / (tile['name'] + '.png')).read_bytes()
    assert hashlib.sha256(data).hexdigest() == tile['sha256']
    print(tile['name'], tile['combined'])
archive = shutil.make_archive(str(work / 'Works-lightmaps-4K'), 'zip', work / 'lightmaps')
dest = root / (work.name + '-4K.zip')
shutil.copyfile(archive, dest)
print('Return this file', dest)
```

Return the archive of five PNGs and `bake.json`. Keep the GLB paired with that manifest. Its mesh names match the PNG stems. The source is the static Works yard from `buildYardMeshes` and fixed model extras in scene metres with glTF Y up. Dynamic leaves and active machinery are excluded. The response crews and their practice props are separate.

UV0 preserves finish coordinates. UV1 is a unique lightmap per mesh with six pixels of inset per chart at 4096. Each tile is baked with the other four present as occluders. Read as **linear data**, with red for ambient visibility, green for direct sun and blue for a precombined 35% ambient and 65% direct mix. Use UV1, glTF image orientation and no sRGB transform. The bake is prepared for later integration. The offline game still lights its yard in real time.

For a local check from the unpacked folder on the Mac, use the game's heavy-job wrapper.

```sh
zsh /path/to/PLAY/hero1/heavy.sh /Applications/Blender.app/Contents/MacOS/Blender -b -t 4 --factory-startup --python-exit-code 1 --python bake-yard.py -- --input Works.glb --out trial --resolution 256 --samples 4
```
