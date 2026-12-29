import { createPass } from './gl.ts'
import { HALF_DEPTH, HALF_LENGTH, HEIGHT, TILT_COS, TILT_SIN } from './geometry.ts'
import type { Pose } from './jelly.ts'
import glassFragment from './shaders/glass.frag?raw'

export type Frame = { width: number; height: number; pixelRatio: number; scale: number; originX: number; originY: number }
export type Light = { x: number; z: number; glow: number }

export function createGlass(gl: WebGL2RenderingContext, page: [number, number, number]) {
  const pass = createPass(gl, glassFragment)
  pass.use()
  gl.uniform2f(pass.at('uHalf'), HALF_LENGTH, HALF_DEPTH)
  gl.uniform1f(pass.at('uHeight'), HEIGHT)
  gl.uniform2f(pass.at('uTilt'), TILT_COS, TILT_SIN)
  gl.uniform3f(pass.at('uPage'), ...page)

  return function draw(ink: WebGLTexture, frame: Frame, pose: Pose, light: Light) {
    pass.use()
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
    gl.bindTexture(gl.TEXTURE_2D, ink)
    gl.uniform2f(pass.at('uCanvas'), frame.width, frame.height)
    gl.uniform1f(pass.at('uPixelRatio'), frame.pixelRatio)
    gl.uniform1f(pass.at('uScale'), frame.scale)
    gl.uniform2f(pass.at('uOrigin'), frame.originX, frame.originY)
    gl.uniform1fv(pass.at('uCrown'), pose.crown)
    gl.uniform2f(pass.at('uShear'), ...pose.shear)
    gl.uniform3f(pass.at('uPoke'), ...pose.poke)
    gl.uniform3f(pass.at('uDish'), ...pose.dish)
    gl.uniform1f(pass.at('uPresence'), pose.presence)
    gl.uniform2f(pass.at('uLamp'), light.x, light.z)
    gl.uniform1f(pass.at('uGlow'), light.glow)
    pass.draw()
  }
}
