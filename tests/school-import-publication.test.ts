import {test} from "node:test";
import assert from "node:assert/strict";
import {publicationPreflight} from "../lib/school-import-publication";
import type {SchoolImportV1} from "../lib/school-import-preview";
const profile={id:"example",revision:"1",timezone:"Asia/Riyadh"};
const evidence=[{source_id:"doc",locator:"page 1",quote:null}];
function fixture():SchoolImportV1{return {contract_version:"1.0",profile_id:"example",config_revision:"1",window:{start:"2026-10-18",end:"2026-10-22",term_label:"1",week_label:"9",timezone:"Asia/Riyadh"},processor:{provider:"test",model:null},sources:[{id:"doc",kind:"combined",uri:"https://example.invalid",revision:"1",sha256:null}],coverage:{schedule:"complete",learning:"complete",calendar:"unknown"},schedule:[{id:"p",date:"2026-10-18",sequence:1,start_time:"08:00",end_time:"08:40",subject:"math",teacher:null,evidence}],learning:[{id:"l",date:"2026-10-18",period_id:"p",subject:"math",title:null,raw_text:"Addition",pages:null,objectives:null,homework:null,activity:null,due_date:null,evidence}],calendar:[],issues:[]};}
test("new week is candidate only",()=>assert.equal(publicationPreflight(fixture(),profile,false).status,"candidate"));
test("existing week blocked even when valid",()=>assert.equal(publicationPreflight(fixture(),profile,true).status,"blocked"));
test("partial or unplaced learning blocked",()=>{const p=fixture();p.coverage.learning="partial";assert.equal(publicationPreflight(p,profile,false).status,"blocked");const q=fixture();q.learning[0].period_id=null;assert.equal(publicationPreflight(q,profile,false).status,"blocked");});
test("unknown subjects and unsupported slot blocked",()=>{const p=fixture();p.schedule[0].subject="new subject";p.learning[0].subject="new subject";assert.equal(publicationPreflight(p,profile,false).status,"blocked");const q=fixture();q.schedule[0].sequence=9;assert.equal(publicationPreflight(q,profile,false).status,"blocked");});
test("source issues prevent publication",()=>{const p=fixture();p.issues.push({code:"layout",message:"Unverified cell",severity:"warning",affected_ids:["p"],evidence});assert.equal(publicationPreflight(p,profile,false).status,"blocked");});
