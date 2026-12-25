import {MmElement} from '../mm-element.js';
import {parseExpression} from '../lib/expression.js';

export class MmUtilMath extends MmElement {
  static info = {title: 'math', author: 'meemoo', description: 'math equation evaluator'};
  static inputs = {
    x: {type: 'float', description: 'hot input, will evaluate when changed', default: 0},
    y: {type: 'float', description: 'cold input, will not evaluate when changed'},
    z: {type: 'float', description: 'cold input, will not evaluate when changed'},
    equation: {
      type: 'string',
      description:
        'f(x,y,z) with + - * / % ^, comparisons, && ||, a ? b : c, sin cos tan asin acos atan atan2 sqrt log exp abs ceil floor round random(n) fac(n) min max pyt(a, b) pow(x, y)',
      default: 'x',
    },
    evaluate: {type: 'bang', description: 'evaluates the equation'},
  };
  static outputs = {equals: {type: 'float', retain: true}};
  static css = `mm-util-math { display: block; padding: 4px; }`;

  setup() {
    const {equation, solution} = this.render(
      '<span data-ref="equation"></span> <span data-ref="solution"></span>'
    );
    this.equationText = equation;
    this.solution = solution;
  }

  onX() {
    this.onEvaluate();
  }

  // y and z have no handler, so they wait for x. A new equation is evaluated on
  // the next frame, when all three have arrived.
  onEquation(source) {
    try {
      this.expression = parseExpression(source);
      this.equationText.textContent = `${source} =`;
      this.changed = true;
      this.requestUpdate();
    } catch {
      this.expression = null;
      this.equationText.textContent = 'error parsing equation';
      this.solution.textContent = '';
    }
  }

  onEvaluate() {
    if (!this.expression) return;
    const {x, y, z} = this.values;
    const variables = Object.fromEntries(
      Object.entries({x, y, z}).filter(([, value]) => value !== undefined)
    );
    try {
      const result = this.expression.evaluate(variables);
      this.solution.textContent = result;
      if (!Number.isNaN(result)) this.emit('equals', result);
    } catch {
      this.solution.textContent = 'error evaluating; got variables?';
    }
  }

  update() {
    if (!this.changed) return;
    this.changed = false;
    this.onEvaluate();
  }
}
MmUtilMath.define('mm-util-math');
