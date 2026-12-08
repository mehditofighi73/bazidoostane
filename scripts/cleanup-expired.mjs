import crypto from "node:crypto";
const serviceAccount=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON||"{}");
const databaseUrl=(process.env.FIREBASE_DATABASE_URL||"").replace(/\/$/,"");
if(!serviceAccount.client_email||!serviceAccount.private_key||!databaseUrl) throw new Error("Missing Firebase service account or database URL");
const b64=value=>Buffer.from(JSON.stringify(value)).toString("base64url");
const issued=Math.floor(Date.now()/1000);
const unsigned=`${b64({alg:"RS256",typ:"JWT"})}.${b64({iss:serviceAccount.client_email,scope:"https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email",aud:serviceAccount.token_uri||"https://oauth2.googleapis.com/token",iat:issued,exp:issued+3600})}`;
const signer=crypto.createSign("RSA-SHA256");signer.update(unsigned);const assertion=`${unsigned}.${signer.sign(serviceAccount.private_key,"base64url")}`;
const tokenResponse=await fetch(serviceAccount.token_uri||"https://oauth2.googleapis.com/token",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion})});
if(!tokenResponse.ok)throw new Error(`OAuth token exchange failed: ${tokenResponse.status} ${await tokenResponse.text()}`);
const {access_token:token}=await tokenResponse.json();
const headers={Authorization:`Bearer ${token}`};
const response=await fetch(`${databaseUrl}/rooms.json`,{headers});if(!response.ok)throw new Error(`Realtime Database read failed: ${response.status} ${await response.text()}`);
const rooms=await response.json()||{};const updates={};
for(const [code,room] of Object.entries(rooms))if(typeof room?.expiresAt==="number"&&room.expiresAt<=Date.now())for(const path of ["rooms","players","members","votes","voteProgress","results"])updates[`${path}/${code}`]=null;
if(!Object.keys(updates).length)console.log("No expired rooms found.");
else{const deletion=await fetch(`${databaseUrl}/.json`,{method:"PATCH",headers:{...headers,"content-type":"application/json"},body:JSON.stringify(updates)});if(!deletion.ok)throw new Error(`Cleanup failed: ${deletion.status} ${await deletion.text()}`);console.log(`Deleted ${Object.keys(updates).length/6} expired rooms.`);}
