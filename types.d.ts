declare module 'blessed-contrib' {
  import * as blessed from 'blessed';
  
  export interface GridOptions {
    rows: number;
    cols: number;
    screen: blessed.Widgets.Screen;
  }

  export class grid {
    constructor(options: GridOptions);
    set(row: number, col: number, rowSpan: number, colSpan: number, element: any, options: any): any;
  }

  export const table: any;
  export const donut: any;
  export const sparkline: any;
  export const log: any;
}
