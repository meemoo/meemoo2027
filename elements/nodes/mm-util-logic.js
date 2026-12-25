import {MmElement} from '../mm-element.js';

const operators = {
  '>': (a, b) => a > b,
  '>=': (a, b) => a >= b,
  '<': (a, b) => a < b,
  '<=': (a, b) => a <= b,
  '==': (a, b) => a === b,
  '!=': (a, b) => a !== b,
};

export class MmUtilLogic extends MmElement {
  static info = {
    title: 'logic',
    author: 'meemoo',
    description: 'greater than (>) less than (<) equal (==) not equal (!=) logic',
  };
  static inputs = {
    number1: {type: 'float', description: 'number to compare', default: 0},
    number2: {type: 'float', description: 'number to compare', default: 0},
    logic: {
      type: 'string',
      description: '> (greater than), >=, < (less than), <=, == (equal), != (not equal)',
      options: Object.keys(operators),
      default: '==',
    },
  };
  static outputs = {
    boolean: {type: 'boolean', retain: true},
    true: {type: 'bang'},
    false: {type: 'bang'},
  };
  static css = `mm-util-logic { display: block; padding: 4px; }`;

  onNumber1() {
    this.test();
  }

  onNumber2() {
    this.test();
  }

  onLogic(logic) {
    if (logic === '=') {
      logic = '==';
      this.persist('logic', logic);
    }
    // Anything else keeps the previous operator
    if (!Object.hasOwn(operators, logic)) return;
    this.operator = logic;
    this.test();
  }

  test() {
    const {number1, number2} = this.values;
    if (number1 === undefined || number2 === undefined || !this.operator) return;
    const result = operators[this.operator](number1, number2);
    this.textContent = `${number1} ${this.operator} ${number2} ${result}`;
    this.emit('boolean', result);
    this.emit(String(result), true);
  }
}
MmUtilLogic.define('mm-util-logic');
