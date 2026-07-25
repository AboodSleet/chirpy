import {  hashPassword, checkPasswordHash, makeJWT, validateJWT,
getBearerToken, makeRefreshToken, getAPIKey } from "./auth.js";

import { getAllChirps, getChirpById, createChirp,
deleteChirp, getChirpsByAuthorId} from "./db/queries/chirps.js";

import { createUser, deleteUsers, getUserByEmail, updateUser, upgradeUserToChirpyRed } from "./db/queries/users.js";
import express, { Request, Response, NextFunction  } from "express";
import { config } from "./config.js";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { createRefreshToken, getUserFromRefreshToken , revokeRefreshToken} from "./db/queries/refresh_tokens.js";

const migrationClient = postgres(config.db.url, { max: 1, } );

await migrate( drizzle(migrationClient), config.db.migrationConfig );

const app = express();
app.use(express.json());
const PORT = 8080;

class BadRequestError extends Error {
  constructor(message: string) {
    super(message);
  }
}

class UnauthorizedError extends Error {
  constructor(message: string) {
    super(message);
  }
}

class ForbiddenError extends Error {
  constructor(message: string) {
    super(message);
  }
}

class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
  }
}

type PolkaRequest = {
  event: string;
  data: {
    userId: string;
  };
};


export async function handlerCreateUser(req: Request , res: Response):Promise<void> {
  type parameters = { email: string; password : string;  };

  const params: parameters = req.body;
  const hashed = await hashPassword(params.password);
  const user = await createUser({ email: params.email,  hashedPassword: hashed });
  if (!user) {
    throw new Error("User already exists");
  }
  const { hashedPassword, ...userResponse } = user;
  res.status(201).json(userResponse);
}

export async function handlerLogin( req: Request, res: Response): Promise<void> {
  type parameters = {
    email: string;
    password: string; 
  };

  const params: parameters = req.body;

  const user = await getUserByEmail(params.email);
  if (!user) {
    throw new UnauthorizedError( "incorrect email or password" );
  }
  const ok = await checkPasswordHash( params.password, user.hashedPassword );
  if (!ok) {
     throw new UnauthorizedError( "incorrect email or password" );
  }

  const accessToken = makeJWT( user.id, 60 * 60, config.api.jwtSecret );

  const refreshToken = makeRefreshToken();
  await createRefreshToken({ 
    token: refreshToken,
    userId: user.id,
    expiresAt:new Date( Date.now()+60*24*60*60*1000 )
  });
  const { hashedPassword, ...userResponse } = user;
  res.status(200).json({ ...userResponse, token: accessToken, refreshToken }); 
}

export async function handlerRefresh( req: Request, res: Response ): Promise<void> {
  const refreshToken = getBearerToken(req);
  const refresh = await getUserFromRefreshToken(refreshToken);
  if (!refresh) {
     throw new UnauthorizedError("invalid refresh token");
  }
  const token = makeJWT(
   refresh.userId,
   60 * 60,
   config.api.jwtSecret 
  );

  res.status(200).json({ token, });
}

export async function handlerRevoke( req: Request, res: Response ): Promise<void> {
  const token = getBearerToken(req);
  await revokeRefreshToken(token);
  res.status(204).send();
  
}

export function middlewareLogResponses(req: Request, res: Response, next: NextFunction): void {
  res.on("finish", ()=>{ 
      const statusCode = res.statusCode;
      if(statusCode !== 200){
          console.log(`[NON-OK] ${req.method} ${req.url} - Status: ${statusCode}`);
      }
  });
  next()
}

export function handlerReadiness(req: Request, res: Response): void {
   res.set("Content-Type", "text/plain; charset=utf-8");
   res.send("OK");
}

export function middlewareMetricsInc(req: Request, res: Response, next: NextFunction):void {
  config.api.fileserverHits++;
  next();
}

export function handlerMetrics(req: Request, res: Response):void {
  res.set("Content-Type", "text/html; charset=utf-8");
  res.send(`
  <html>
    <body>
      <h1>Welcome, Chirpy Admin</h1>
      <p>Chirpy has been visited ${config.api.fileserverHits} times!</p>
    </body>
  </html>
   `);
}

export async function handlerReset(req: Request, res: Response ):Promise<void> {
  if (config.api.platform !== "dev") {
    res.status(403).json({
        error: "Forbidden",
    });
    return;
  }
  await deleteUsers();
  config.api.fileserverHits = 0;
  res.set("Content-Type", "text/plain; charset=utf-8");
  res.send("Hits reset to 0");
}

export async function  handlerValidateChirp(req: Request, res: Response): Promise<void> {
  type parameters = {
    body: string;
  }
  res.set("Content-Type", "application/json");
    const params: parameters = req.body;

    if (params.body.length > 140) {
       throw new BadRequestError ("Chirp is too long. Max length is 140");
    }
    const badWords= [ "kerfuffle", "sharbert", "fornax",];
    const words = params.body.split(" ");
  
    const cleanedWords = words.map((word) => {
      const lower = word.toLowerCase();
    
      if (badWords.includes(lower)) {
        return "****";
      }
      return word;
     });
   
    const cleanedBody = cleanedWords.join(" ");

    res.status(200).json({ cleanedBody } );
    
}

export function middlewareError(err:Error, req: Request,res : Response, next: NextFunction ): void {

  if (err instanceof BadRequestError) {
    res.status(400).json({ error: err.message });
    return;
  }

  if (err instanceof UnauthorizedError) {
    res.status(401).json({ error: err.message });
    return;
  }
  if (err instanceof ForbiddenError) {
    res.status(403).json({ error: err.message });
    return;
  }
  if (err instanceof NotFoundError) {
    res.status(404).json({ error: err.message });
    return;
  }
  console.log(err);

    res.status(500).json({ error: "Something went wrong on our end" } );
}

export async function handlerCreateChirp(req: Request , res: Response ):Promise<void> {
   let userId: string;
   try{
     const token = getBearerToken(req);
     userId = validateJWT(token, config.api.jwtSecret);
   } catch { throw new UnauthorizedError("invalid token"); } 
   type parameters = { 
       body : string ; 
   }  
   const params : parameters = req.body;
   if (params.body.length > 140) {
    throw new BadRequestError( "Chirp is too long. Max length is 140" );
   }
   const badWords = ["kerfuffle", "sharbert", "fornax",];

   const words = params.body.split(" ");

   const cleanedWords = words.map((word) => {

    const lower = word.toLowerCase();

    if (badWords.includes(lower)) {
       return "****";
    }

    return word;
   });


  const cleanedBody = cleanedWords.join(" ");


  const chirp = await createChirp({
    body: cleanedBody,
    userId,
  });


  res.status(201).json(chirp);
}

export async function handlerGetAllChirps( req: Request, res: Response ): Promise<void> {
    
    let sort = "asc";
    const sortQuery = req.query.sort;
    if (typeof sortQuery === "string") {
       sort = sortQuery;
    }

    let authorId = "";
    const authorIdQuery = req.query.authorId;

    if (typeof authorIdQuery === "string") {
        authorId = authorIdQuery;
    }

    let chirps;

    if (authorId !== "") {
        chirps = await getChirpsByAuthorId(authorId);
    } else {
        chirps = await getAllChirps();
    }
    
    chirps.sort((a, b) => {
    if (sort === "desc") {
        return b.createdAt.getTime() - a.createdAt.getTime();
    }

    return a.createdAt.getTime() - b.createdAt.getTime();
}); 

    res.status(200).json(chirps);
}

export async function handlerGetChirp(req: Request<{ chirpId: string }> , res: Response):Promise<void> {
  const chirpId = req.params.chirpId;
  const chirp = await getChirpById(chirpId);
  if(!chirp) {
    res.status(404).json({error : "Chirp not found", });
  return;
  }
  res.status(200).json(chirp);
}

export async function handlerUpdateUser(req:Request , res:Response):Promise<void> {
 try{
   type parameters = { email: string , password: string };
   const token = getBearerToken(req);
   const userId = validateJWT(token, config.api.jwtSecret);
   const params: parameters = req.body;
   const hashedPassword = await hashPassword( params.password );
   const user = await updateUser( userId , params.email , hashedPassword );
   const { hashedPassword: _, ...userResponse} = user;
   res.status(200).json(userResponse);
  
  } catch { 
     throw new UnauthorizedError("invalid token");
  }
}

export async function handlerDeleteChirp( req: Request<{ chirpId: string }> , res: Response ): Promise<void>{
  
   let userId: string;
   try {
	
	const token = getBearerToken(req);
	userId = validateJWT(token, config.api.jwtSecret);
    
    } catch { 
	throw new UnauthorizedError("invalid token");
     }

  const chirpId = req.params.chirpId;
  const chirp = await getChirpById(chirpId);
	
  if(!chirp) {
     throw new NotFoundError("chirp not found");
  }
  if(chirp.userId !==userId) {
     throw new ForbiddenError("you are not the author");
  }
	
  await deleteChirp(chirpId);
  res.status(204).send();
}

export async function handlerPolkaWebhook(
  req: Request,
  res: Response
): Promise<void> {
 
  let apiKey: string;

  try {
     apiKey = getAPIKey(req);
  } catch {
     throw new UnauthorizedError("missing or invalid API key");
   }
  const params: PolkaRequest = req.body;

  if (params.event !== "user.upgraded") {
    res.status(204).send();
    return;
  }

  const user = await upgradeUserToChirpyRed(params.data.userId);

  if (!user) {
    throw new NotFoundError("user not found");
  }

  res.status(204).send();
}

app.use(middlewareLogResponses);
app.post("/api/users", handlerCreateUser);
app.put("/api/users", handlerUpdateUser);
app.post("/api/login", handlerLogin);
app.post("/api/refresh", handlerRefresh);
app.post("/api/revoke", handlerRevoke);
app.post("/api/polka/webhooks", handlerPolkaWebhook);
app.get("/api/healthz", handlerReadiness);
app.post("/api/chirps", handlerCreateChirp);
app.get("/api/chirps", handlerGetAllChirps);
app.get("/api/chirps/:chirpId", handlerGetChirp);
app.delete("/api/chirps/:chirpId", handlerDeleteChirp);
app.get("/admin/metrics", handlerMetrics); 
app.post("/admin/reset", handlerReset);
app.use("/app", middlewareMetricsInc); 
app.use("/app", express.static("./src/app")); 
app.use(middlewareError);

app.listen(PORT, () => {
  console.log(`Server is running at http://localhost:${PORT}`);
});
