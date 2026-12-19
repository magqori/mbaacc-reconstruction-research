import { makeDecodeResponse,                          } from './decode-protocol.js';

const scope = globalThis       ;

if (
  typeof scope.postMessage === 'function' &&
  typeof scope.addEventListener === 'function' &&
  typeof scope.document === 'undefined'
) {
  scope.addEventListener('message', (event     ) => {
    const request = event?.data                       ;
    if (!request || typeof request.id !== 'number' || typeof request.kind !== 'string') {
      return;
    }
    const { response, transfer } = makeDecodeResponse(request);
    scope.postMessage(response, transfer);
  });
}
