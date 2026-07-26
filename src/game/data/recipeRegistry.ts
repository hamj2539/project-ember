import rawRecipes from "./recipes.json";
import { RecipeRegistry } from "../domain/recipes";
import { itemRegistry } from "./itemRegistry";

export const recipeRegistry = new RecipeRegistry(rawRecipes, itemRegistry);
