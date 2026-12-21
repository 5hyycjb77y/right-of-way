import type {Rect} from "../works-xl/machine";

// XL metres, east and north. Bay zero is the west bay. Its open face is south.
// The parent in Three translates by [east,0,-north] without yaw.
export const salvageSite={
 east:216,north:96,
 pad:[199,49,249,125] as Rect,
 links:[[189,51,199,65],[189,109,199,123]] as Rect[],
 drop:[210,87,237,105] as Rect
};
