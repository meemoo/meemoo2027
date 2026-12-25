// The types of ports: "int float number string color boolean bang image
// animation audio array json all", with an optional suffix that only informs,
// as in "array:f4" or "data:image/gif".

export const kebab = (name) => name.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());

export const isNumeric = (type) => type === 'int' || type === 'float' || type === 'number';

// "array:f4" is an array, "color:hsla" is a color, "data:image/gif" is data
export const baseType = (type = 'all') => type.split(':')[0] || 'all';

// Returns undefined for a value that makes no sense for the type.
export function coerce(type, value) {
  if (value === undefined || value === null) return undefined;
  switch (baseType(type)) {
    case 'int':
    case 'float':
    case 'number': {
      if (value === '' || typeof value === 'object') return undefined;
      const number = Number(value);
      if (Number.isNaN(number)) return undefined;
      return type === 'int' ? Math.round(number) : number;
    }
    case 'boolean':
      return value === '' ? true : Boolean(value) && value !== 'false';
    case 'string':
    case 'color':
      return typeof value === 'object' ? undefined : String(value);
    case 'array':
    case 'json':
      if (typeof value !== 'string') return value;
      try {
        return JSON.parse(value);
      } catch {
        return value.split(',').map((item) => {
          const text = item.trim();
          return text !== '' && !Number.isNaN(Number(text)) ? Number(text) : text;
        });
      }
    default:
      return value;
  }
}

// The attribute text that coerce() reads back as the same value.
export function serialize(type, value) {
  if (value === undefined || value === null) return null;
  if (typeof value === 'object') {
    if (baseType(type) === 'array' && value.every?.((v) => typeof v === 'number')) {
      return value.join(', ');
    }
    return JSON.stringify(value);
  }
  return String(value);
}
