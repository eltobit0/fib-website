import { prerenderToNodeStream } from 'react-dom/static';
import { text } from 'node:stream/consumers';
import App from './App.jsx';

export async function render(page) {
    const errors = [];
    const { prelude } = await prerenderToNodeStream(<App initialPage={page} />, { onError: (e) => errors.push(e) });
    const html = await text(prelude);
    if (errors.length) throw errors[0];
    return html;
}
