import { scan, type ScanRequest, type ScanResult } from './scan.ts';

export type ScanMessage = { id: number; request: ScanRequest };
export type ScanReply = { id: number; result?: ScanResult; error?: string };

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<ScanMessage>) => void) | null;
  postMessage(reply: ScanReply): void;
};

scope.onmessage = ({ data: { id, request } }) => {
  try {
    scope.postMessage({ id, result: scan(request) });
  } catch (error) {
    scope.postMessage({ id, error: String(error) });
  }
};
