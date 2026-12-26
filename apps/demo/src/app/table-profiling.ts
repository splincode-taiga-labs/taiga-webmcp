import {type DemoState} from './demo-state';
import {readEmployeeSnapshot} from './demo-tools';

function measure(name: string, start: number, end: number): void {
    // Keep only the latest sample in the performance buffer.
    performance.clearMeasures(name);
    performance.measure(name, {
        start,
        end,
        detail: {
            devtools: {
                dataType: 'track-entry',
                trackGroup: 'Taiga WebMCP',
                track: 'Employee snapshot',
            },
        },
    });
}

/** Profile the same projection and JSON encoding as the read tool, without invoking it. */
export function profileEmployeeSnapshot(state: DemoState): string {
    const start = performance.now();
    const snapshot = readEmployeeSnapshot(state);
    const readEnd = performance.now();
    const text = JSON.stringify(snapshot);
    const serializeEnd = performance.now();

    measure('WebMCP: read employees', start, readEnd);
    measure('WebMCP: serialize employees', readEnd, serializeEnd);

    return text;
}
