import {mount,card,manifest} from "./harness.mjs";
import {popup} from "./receipt.mjs";
const b=await mount(card(1)+card(2),{popup:popup()});
await b.choose(2);
await b.go();
console.log(manifest.version,b.status(),b.log,"records:",b.ext.local.state.records?.map(r=>r.status));
