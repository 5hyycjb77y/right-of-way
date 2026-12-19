export type Participants={participants:{id:string}[]};
export class DiscordSDK {
 constructor(clientId:string,options:{disableConsoleLogOverride:boolean});
 readonly clientId:string;
 readonly platform:"desktop"|"mobile";
 readonly instanceId:string;
 ready():Promise<void>;
 subscribe(event:"ACTIVITY_INSTANCE_PARTICIPANTS_UPDATE",cb:(p:Participants)=>void):Promise<unknown>;
 subscribe(event:"THERMAL_STATE_UPDATE",cb:(p:{thermal_state:number})=>void):Promise<unknown>;
 commands:{
  authorize(options:{client_id:string,response_type:"code",prompt:"none",scope:["identify"]}):Promise<{code:string}>;
  getActivityInstanceConnectedParticipants():Promise<Participants>;
  openInviteDialog():Promise<unknown>;
  openExternalLink(options:{url:string}):Promise<unknown>;
  encourageHardwareAcceleration():Promise<unknown>;
 };
}
