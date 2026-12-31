// A small, safe expression parser: "x * 2 + sin(y)". Never uses eval.
const functions = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  atan2: Math.atan2,
  sqrt: Math.sqrt,
  log: Math.log,
  ln: Math.log,
  exp: Math.exp,
  abs: Math.abs,
  ceil: Math.ceil,
  floor: Math.floor,
  round: Math.round,
  sign: Math.sign,
  min: Math.min,
  max: Math.max,
  pow: Math.pow,
  hypot: Math.hypot,
  pyt: Math.hypot,
  random: (max = 1) => Math.random() * max,
  fac: (n) => {
    let result = 1;
    for (let i = 2; i <= n; i++) result *= i;
    return result;
  },
};
const constants = {PI: Math.PI, pi: Math.PI, E: Math.E};

const binary = [
  {'||': (a, b) => (a || b ? 1 : 0), or: (a, b) => (a || b ? 1 : 0)},
  {'&&': (a, b) => (a && b ? 1 : 0), and: (a, b) => (a && b ? 1 : 0)},
  {
    '==': (a, b) => (a === b ? 1 : 0),
    '!=': (a, b) => (a !== b ? 1 : 0),
    '<=': (a, b) => (a <= b ? 1 : 0),
    '>=': (a, b) => (a >= b ? 1 : 0),
    '<': (a, b) => (a < b ? 1 : 0),
    '>': (a, b) => (a > b ? 1 : 0),
  },
  {'+': (a, b) => a + b, '-': (a, b) => a - b},
  {'*': (a, b) => a * b, '/': (a, b) => a / b, '%': (a, b) => a % b},
];

export function parseExpression(source) {
  const pattern =
    /\s*(?:(\d+\.?\d*(?:e[-+]?\d+)?|\.\d+)|([A-Za-z_]\w*)|(\|\||&&|==|!=|<=|>=|[-+*/%^()<>,?:]))/giy;
  const tokens = [];
  const text = String(source).trimEnd();
  while (pattern.lastIndex < text.length) {
    const start = pattern.lastIndex;
    const match = pattern.exec(text);
    if (!match) throw new Error(`Unexpected "${text.slice(start).trim()[0]}"`);
    const [, number, name, symbol] = match;
    tokens.push(number !== undefined ? {number: Number(number)} : name ? {name} : {symbol});
  }

  const variables = new Set();
  let at = 0;
  const peek = () => tokens[at]?.symbol ?? tokens[at]?.name;
  const take = (symbol) => {
    if (tokens[at]?.symbol !== symbol) return false;
    at++;
    return true;
  };
  const expect = (symbol) => {
    if (!take(symbol)) throw new Error(`Expected "${symbol}"`);
  };

  const ternary = () => {
    const test = level(0);
    if (!take('?')) return test;
    const yes = ternary();
    expect(':');
    const no = ternary();
    return (vars) => (test(vars) ? yes(vars) : no(vars));
  };
  const level = (index) => {
    if (index === binary.length) return unary();
    let left = level(index + 1);
    while (Object.hasOwn(binary[index], peek() ?? '')) {
      const operate = binary[index][peek()];
      at++;
      const before = left;
      const right = level(index + 1);
      left = (vars) => operate(before(vars), right(vars));
    }
    return left;
  };
  const unary = () => {
    if (take('-')) {
      const value = unary();
      return (vars) => -value(vars);
    }
    if (take('+')) return unary();
    return power();
  };
  const power = () => {
    const base = primary();
    if (!take('^')) return base;
    const exponent = unary();
    return (vars) => Math.pow(base(vars), exponent(vars));
  };
  const primary = () => {
    const token = tokens[at++];
    if (!token) throw new Error('Unexpected end');
    if (token.number !== undefined) return () => token.number;
    if (token.symbol === '(') {
      const inner = ternary();
      expect(')');
      return inner;
    }
    if (!token.name) throw new Error(`Unexpected "${token.symbol}"`);
    const {name} = token;
    if (take('(')) {
      if (!Object.hasOwn(functions, name)) throw new Error(`Unknown function "${name}"`);
      const args = [];
      if (!take(')')) {
        do args.push(ternary());
        while (take(','));
        expect(')');
      }
      return (vars) => functions[name](...args.map((arg) => arg(vars)));
    }
    if (Object.hasOwn(constants, name)) return () => constants[name];
    variables.add(name);
    return (vars) => {
      if (!Object.hasOwn(vars, name)) throw new Error(`Unknown variable "${name}"`);
      return Number(vars[name]);
    };
  };

  const evaluate = ternary();
  if (at < tokens.length) throw new Error('Unexpected input after the expression');
  return {evaluate, variables: [...variables]};
}
