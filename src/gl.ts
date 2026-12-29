import screenVertex from './shaders/screen.vert?raw'

function compile(gl: WebGL2RenderingContext, type: GLenum, source: string) {
  const shader = gl.createShader(type)!
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  return shader
}

export function createPass(gl: WebGL2RenderingContext, fragmentSource: string) {
  const shaders = [compile(gl, gl.VERTEX_SHADER, screenVertex), compile(gl, gl.FRAGMENT_SHADER, fragmentSource)]
  const program = gl.createProgram()
  shaders.forEach((shader) => gl.attachShader(program, shader))
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const logs = shaders.map((shader) => gl.getShaderInfoLog(shader)).filter(Boolean)
    throw new Error(`Shader failed to build: ${logs.join('\n') || gl.getProgramInfoLog(program)}`)
  }

  const locations = new Map<string, WebGLUniformLocation | null>()
  const at = (name: string) => {
    if (!locations.has(name)) locations.set(name, gl.getUniformLocation(program, name))
    return locations.get(name)!
  }

  return {
    at,
    use: () => gl.useProgram(program),
    draw: () => gl.drawArrays(gl.TRIANGLES, 0, 3),
  }
}
