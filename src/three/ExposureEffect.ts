import { Effect } from 'postprocessing'
import { Uniform } from 'three'

/** Linear pre-tonemap exposure (in stops-as-multiplier), driven per frame by the camera rig. */
export class ExposureEffect extends Effect {
  constructor() {
    super(
      'ExposureEffect',
      /* glsl */ `
      uniform float exposure;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        outputColor = vec4(inputColor.rgb * exposure, inputColor.a);
      }`,
      { uniforms: new Map([['exposure', new Uniform(1)]]) },
    )
  }
  set exposure(v: number) {
    this.uniforms.get('exposure')!.value = v
  }
}

export const exposureEffect = new ExposureEffect()
