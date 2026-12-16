import {test} from "node:test";
import assert from "node:assert/strict";
import {verifyFamilyLock,syncFamilyLockUser,clearFamilyLock,enrollFamilyLock} from "../lib/family-lock.ts";

const map=new Map();
Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
 getItem:(key)=>map.get(key)??null,setItem:(key,value)=>map.set(key,value),
 removeItem:(key)=>map.delete(key),
}});
let connected=true;
Object.defineProperty(globalThis,"navigator",{configurable:true,value:{get onLine(){return connected;}}});
test("family lock enrolls online, unlocks offline locally, rejects wrong passwords, and is account scoped",async()=>{
 const password="a unique family password (test only)";
 let requests=0;
 const online=async(value)=>{requests++;assert.equal(value,password);return "family-user";};
 syncFamilyLockUser("family-user");
 connected=false;
 await assert.rejects(verifyFamilyLock(password,online),/Connect to the internet once/);
 assert.equal(requests,0);
 connected=true;
 assert.equal(await verifyFamilyLock(password,online),"online");
 assert.equal(requests,1);
 const stored=JSON.parse(map.get("taym.family-lock.v1"));
 assert.equal(stored.userId,"family-user");assert.equal(stored.salt.length,32);assert.equal(stored.hash.length,64);
 assert.ok(!JSON.stringify(stored).includes(password));
 connected=false;
 assert.equal(await verifyFamilyLock(password,online),"local");
 await assert.rejects(verifyFamilyLock("wrong",online),/Incorrect password/);
 await assert.rejects(verifyFamilyLock(password,online,true),/Connect to the internet/);
 assert.equal(requests,1);
 connected=true;
 assert.equal(await verifyFamilyLock(password,online),"local");
 await assert.rejects(verifyFamilyLock("wrong",online),/Incorrect password/);
 assert.equal(requests,1);
 syncFamilyLockUser(null);connected=false;
 assert.equal(await verifyFamilyLock(password,online),"local");
 connected=true;
 assert.equal(await verifyFamilyLock(password,online,true),"online");
 assert.equal(requests,2);
 syncFamilyLockUser("other-user");connected=false;
 await assert.rejects(verifyFamilyLock(password,online),/Connect to the internet once/);
 assert.equal(map.size,0);
 clearFamilyLock();
});


test("password sign-in pre-enrolls the device; lock is local even during auth initialization",async()=>{
 clearFamilyLock();connected=true;await enrollFamilyLock("test secret","signed-in");syncFamilyLockUser(null);connected=false;
 assert.equal(await verifyFamilyLock("test secret",async()=>{throw Error("unexpected network")}),"local");
 clearFamilyLock();
});
