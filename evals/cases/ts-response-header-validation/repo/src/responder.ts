import { mergeHeaders, normalizeHeaders } from './headers.ts';
import type { HeaderInput, HeaderLayer, ResponseHeaders } from './headers.ts';

export interface ResponderOptions {
  /** Default headers for a group of routes. */
  headers?: HeaderInput;
}

export interface ResponseOptions {
  status?: number;
  /** Headers specific to this response. */
  headers?: HeaderInput;
}

export interface ResponseDescriptor {
  status: number;
  headers: ResponseHeaders;
  body: string;
}

export interface Responder {
  json(data: unknown, options?: ResponseOptions): ResponseDescriptor;
  text(body: string, options?: ResponseOptions): ResponseDescriptor;
  empty(options?: ResponseOptions): ResponseDescriptor;
}

interface ResponseFormat {
  status: number;
  headers: HeaderLayer;
}

const jsonFormat: ResponseFormat = {
  status: 200,
  headers: normalizeHeaders({ 'Content-Type': 'application/json; charset=utf-8' }),
};

const textFormat: ResponseFormat = {
  status: 200,
  headers: normalizeHeaders({ 'Content-Type': 'text/plain; charset=utf-8' }),
};

const emptyFormat: ResponseFormat = {
  status: 204,
  headers: normalizeHeaders(),
};

/** Build descriptors that a gateway adapter can write as HTTP responses. */
export function createResponder(options: ResponderOptions = {}): Responder {
  const defaults = normalizeHeaders(options.headers);

  function build(
    format: ResponseFormat,
    body: string,
    { status = format.status, headers }: ResponseOptions = {},
  ): ResponseDescriptor {
    return {
      status,
      headers: mergeHeaders(format.headers, defaults, normalizeHeaders(headers)),
      body,
    };
  }

  return {
    json(data, options) {
      const body = JSON.stringify(data);
      if (body === undefined) {
        throw new TypeError('JSON response requires a serializable value');
      }

      return build(jsonFormat, body, options);
    },

    text(body, options) {
      return build(textFormat, body, options);
    },

    empty(options) {
      return build(emptyFormat, '', options);
    },
  };
}
