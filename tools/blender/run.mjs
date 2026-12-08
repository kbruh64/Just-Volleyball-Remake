// Runs the Blender asset build headless. Override the Blender path with the BLENDER env var.
import { spawnSync } from 'node:child_process'
const blender = process.env.BLENDER || 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe'
const r = spawnSync(blender, ['-b', '--factory-startup', '--python', 'tools/blender/build_assets.py', '--',
  'public/models', 'assets/source/preview.png', 'assets/source/spike_beach_assets.blend'], { stdio: 'inherit' })
process.exit(r.status ?? 1)
