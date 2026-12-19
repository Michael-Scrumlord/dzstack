const areaPattern = /^[a-z0-9][a-z0-9-]*$/u;
const codePattern = /^[a-z0-9][a-z0-9._-]*$/u;

type Fold = (part: string) => string;

function defaultFold(part: string): string {
  return part.normalize('NFKC').toLowerCase();
}

function areaName(value: string, fold: Fold): string {
  const area = fold(value.trim());
  if (!areaPattern.test(area)) {
    throw new TypeError('Invalid waypoint area');
  }
  return area;
}

function waypointCode(value: string, fold: Fold): string {
  const code = fold(value.trim());
  if (!codePattern.test(code)) {
    throw new TypeError('Invalid waypoint code');
  }
  return code;
}

export class Keys {
  private readonly baseArea: string;
  private readonly aliases = new Map<string, string>();
  private readonly fold: Fold;

  constructor(
    defaultArea: string,
    areaAliases: Readonly<Record<string, string>> = {},
    fold: Fold = defaultFold,
  ) {
    this.fold = fold;
    for (const [alias, canonical] of Object.entries(areaAliases)) {
      const from = areaName(alias, fold);
      if (this.aliases.has(from)) {
        throw new TypeError('Duplicate waypoint area alias');
      }
      this.aliases.set(from, areaName(canonical, fold));
    }
    const area = areaName(defaultArea, fold);
    this.baseArea = this.aliases.get(area) ?? area;
  }

  resolve(raw: string): string {
    // Split before folding. A character changed to ':' by folding is not
    // syntax and will fail the validation for the component containing it.
    const separator = raw.indexOf(':');
    if (separator === -1) {
      return `${this.baseArea}:${waypointCode(raw, this.fold)}`;
    }
    const area = areaName(raw.slice(0, separator), this.fold);
    const code = waypointCode(raw.slice(separator + 1), this.fold);
    return `${this.aliases.get(area) ?? area}:${code}`;
  }
}
