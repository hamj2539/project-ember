import rawItems from "./items.json";
import { ItemRegistry } from "../domain/items";

export const itemRegistry = new ItemRegistry(rawItems);
