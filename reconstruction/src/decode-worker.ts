import { makeDecodeResponse, type DecodeWorkerRequest } from './decode-protocol.js';

const scope = globalThis as any;

if (
  typeof scope.postMessage === 'function' &&
  typeof scope.addEventListener === 'function' &&
  typeof scope.document === 'undefined'
) {
  scope.addEventListener('message', (event: any) => {
    const request = event?.data as DecodeWorkerRequest;
    if (!request || typeof request.id !== 'number' || typeof request.kind !== 'string') {
      return;
    }
    const { response, transfer } = makeDecodeResponse(request);
    scope.postMessage(response, transfer);
  });
}
