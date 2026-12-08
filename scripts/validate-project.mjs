import fs from "node:fs";import path from "node:path";
for(const pack of ["travel","friends","family"]){const file=path.join("src/data/packs",`${pack}.json`);const data=JSON.parse(fs.readFileSync(file,"utf8"));if(data.length!==20||new Set(data.map(x=>x.id)).size!==20||data.some(x=>!x.title||!x.prompt))throw new Error(`Invalid question pack ${pack}`);}
const rules=JSON.parse(fs.readFileSync("database.rules.json","utf8"));for(const key of ["rooms","players","members","votes","voteProgress","results"])if(!rules.rules[key])throw new Error(`Missing Firebase rules path ${key}`);
console.log("Validated 60 source questions and Firebase rules JSON.");
