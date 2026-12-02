declare module "ogl" {
  export class Renderer {
    [key: string]: any;
    constructor(options?: any);
  }
  export class Program {
    [key: string]: any;
    constructor(gl: any, options?: any);
  }
  export class Mesh {
    [key: string]: any;
    constructor(gl: any, options?: any);
  }
  export class Triangle {
    [key: string]: any;
    constructor(gl: any);
  }
  export class Vec3 {
    [key: string]: any;
    constructor(x?: number, y?: number, z?: number);
  }
}
