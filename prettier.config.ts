import config from '@taiga-ui/prettier-config';
import type {Config} from 'prettier';

const taiga = config as Config;

export default {
    ...taiga,
    overrides: [
        ...(taiga.overrides ?? []),
        {
            files: '*.md',
            options: {
                proseWrap: 'preserve',
                plugins: [...(taiga.plugins ?? []), 'prettier-plugin-taiga-mdast'],
            },
        },
    ],
} satisfies Config;
