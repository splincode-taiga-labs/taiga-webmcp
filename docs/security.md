# WebMCP security and authorization

The helpers validate semantic arguments and format results. They are not an authorization layer, sandbox, data-loss prevention system, or user-confirmation UI. The host application remains responsible for authorization, business rules and side effects.

For a returning-agent scenario, see [authorization on every call](agent-authorization.md).

## Tool annotations

Angular 22.2 supports the native annotations below.

- `readOnlyHint`: read snapshots advertise `true`; all five state-changing helpers advertise `false`.
- `untrustedContentHint`: read snapshots and single-selection labels advertise `true`, since application data may contain untrusted text.
- `consequentialHint`: not inferred by helpers; only the host knows whether a callback has consequential effects.

Annotations are advisory. A read-only callback must actually avoid changing user-visible state, and a client is not required to enforce confirmation from a hint. An application can extend a descriptor using Angular's native annotation field; preserve its existing hints.

## Authorized projections

Never return entire services, domain entities, tokens, private notes or arbitrary DOM state. Explicitly project fields needed for the tool and authorize access before returning them.

```ts
const readEmployees = tuiWebMcpReadTool({
    name: 'readEmployees',
    description: 'Read employee names visible to the current user.',
    read: async (signal) => {
        const api = inject(EmployeesApi);

        // The endpoint must authorize access for the current authenticated user.
        const employees = await api.getVisibleEmployees(signal);

        return employees.map(({id, name}) => ({id, name}));
    },
    maxBytes: 16_384,
});
```

This illustrative application service is not part of the library. Obtain dependencies before the first await. Reevaluate access at invocation time, not registration time. A stale allowed ID is not a permanent permission. Selection options should reflect current access, and any server mutation must independently reauthorize the target. An oversized snapshot is rejected in full, but the limit is not a redaction or serialization-memory guarantee. Treat returned text as data, never as agent instructions.

## Consequential mutations

For local filtering, sorting and pagination, the callback generally updates UI state. If the callback also writes server data or triggers consequential effects, require an actual user confirmation for the specific operation and recheck permissions at the server. Do not rely on an agent-supplied boolean such as `confirmed: true`, the tool description, or an annotation as evidence of consent.

```ts
const selection = tuiWebMcpSelectionTool({
    name: 'chooseEmployee',
    description: 'Choose an employee after explicit user confirmation.',
    options: () => inject(EmployeesState).allowedOptions(),
    select: async (id, signal) => {
        const confirmation = inject(ConfirmationService);
        const api = inject(EmployeesApi);

        if (!(await confirmation.requestEmployeeSelection(id, signal))) {
            throw new Error('Selection not confirmed');
        }

        signal?.throwIfAborted();
        await api.confirmSelection(id, signal);
    },
});

const confirmedSelection = {
    ...selection,
    annotations: {...selection.annotations, consequentialHint: true},
};
```

The example uses hypothetical application-owned services, not a new library API. The confirmation service must require a real human action, bind confirmation to the exact operation, and handle cancellation; the server must check authorization again. Validation failures do not call the mutation callback. Callback rejection produces a generic error, not a rollback: the application must avoid committing before its checks pass and handle partial failures and concurrent changes.

## Native Signal Forms

Use Angular's built-in form integration and the same submission authorization for both UI and agent calls. The inferred input schema does not enforce every business validation rule. In Angular 22.2.3, a failed native form submission returns text starting with "Form submission failed" and may not set `isError`. Invalid arguments can still populate the form model. Test that the business submission did not happen rather than assuming no UI state changed.

The demo only saves an in-memory draft. Its rejection test verifies that an invalid team cannot replace the last valid draft. It is not a production server authorization example.

See [Angular WebMCP](https://angular.dev/ai/webmcp) and [Angular 22.2.3 tool types](https://github.com/angular/angular/blob/v22.2.3/packages/core/src/webmcp/types.ts).
