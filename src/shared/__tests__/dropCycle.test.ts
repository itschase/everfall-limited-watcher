import assert from "node:assert/strict";
import test from "node:test";
import { advanceDropCycle, inferLatestCompleteSellout } from "../../dropCycle";

test("a partial sellout retains the original batch count until the last vehicle sells", () => {
  const a = { id:"1", name:"One", description:"", images:[], detectedAt:100, verifiedAt:200, soldOutAt:200 };
  const b = { ...a, id:"2", soldOutAt:undefined };
  const active = advanceDropCycle(["2"],["2"],undefined,[a,b],200);
  assert.deepEqual(active,{activeIds:["2","1"]});
  const sold = advanceDropCycle(["2"],[],active,[a,b],300);
  assert.deepEqual(sold,{soldOut:{at:300,count:2}});
  assert.deepEqual(advanceDropCycle([],[],sold,[],400),sold);
  assert.deepEqual(advanceDropCycle([],["3"],sold,[],500),{activeIds:["3"]});
  assert.equal(inferLatestCompleteSellout([a,b],300),null);
  assert.deepEqual(inferLatestCompleteSellout([a,{...b,soldOutAt:300}],300),{at:300,count:2});
});
