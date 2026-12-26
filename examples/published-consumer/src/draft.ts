import {Component, signal} from '@angular/core';
import {form, FormField, FormRoot, required, validate} from '@angular/forms/signals';
import {TuiInput} from '@taiga-ui/core';

@Component({
    selector: 'app-draft',
    imports: [FormField, FormRoot, TuiInput],
    template: `
        <h1>Local draft</h1>
        <form [formRoot]="draft">
            <label for="draft-title">Title</label>
            <tui-textfield>
                <input
                    id="draft-title"
                    tuiInput
                    [formField]="draft.title"
                />
            </tui-textfield>
            @if (draft.title().touched() && draft.title().invalid()) {
                <div role="alert">
                    @for (error of draft.title().errors(); track error.kind) {
                        <p>{{ error.message }}</p>
                    }
                </div>
            }
            <button type="submit">Save local draft</button>
        </form>
        <p
            aria-live="polite"
            data-testid="saved-draft"
        >
            {{ savedTitle() || 'Nothing saved' }}
        </p>
    `,
})
export class Draft {
    protected readonly savedTitle = signal('');
    protected readonly draft = form(
        signal({title: ''}),
        (path) => {
            required(path.title, {message: 'Enter a draft title.'});
            validate(path.title, ({value}) =>
                value().trim().toLowerCase() === 'reserved'
                    ? {kind: 'reservedTitle', message: 'This example title is reserved.'}
                    : null,
            );
        },
        {
            experimentalWebMcpTool: {
                name: 'saveLocalDraft',
                description: 'Save a title in this local example only.',
            },
            submission: {
                action: (field) => {
                    this.savedTitle.set(field().value().title);
                    return Promise.resolve();
                },
            },
        },
    );
}
