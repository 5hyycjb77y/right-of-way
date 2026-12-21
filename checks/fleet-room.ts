import {toyRooms,wakeRoom} from "./net-object";
(async()=>{await toyRooms();await wakeRoom();await wakeRoom(true)})().catch(e=>{console.error(e);process.exitCode=1});
