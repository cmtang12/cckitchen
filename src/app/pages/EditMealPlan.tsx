import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router";
import { mealPlanAPI, recipeAPI } from "../services/api";
import { MealPlan, Recipe, PlannedMeal } from "../types";
import { Card, CardContent } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Badge } from "../components/ui/badge";
import { ScrollArea } from "../components/ui/scroll-area";
import {
  ArrowLeft,
  Loader2,
  Plus,
  Search,
  X,
  Check,
  UtensilsCrossed,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { DndProvider, useDrag, useDrop } from "react-dnd";
import { HTML5Backend } from "react-dnd-html5-backend";
import { formatCookingTime } from "../utils/formatTime";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "../components/ui/dialog";
import { tagLabel, methodLabel } from "../utils/recipeOptions";
import { RecipeImage } from "../components/RecipeImage";
import { hasPhoto } from "../services/recipeImages";

const RECIPE_CARD_TYPE = "RECIPE_CARD";

// Drop Zone Component for reordering
interface DropZoneProps {
  index: number;
  onDrop: (draggedMealId: string, targetIndex: number) => void;
}

function DropZone({ index, onDrop }: DropZoneProps) {
  const [{ isOver }, drop] = useDrop(() => ({
    accept: RECIPE_CARD_TYPE,
    drop: (item: { mealId: string }) => {
      onDrop(item.mealId, index);
    },
    collect: (monitor) => ({
      isOver: monitor.isOver(),
    }),
  }));

  return (
    <div
      ref={drop}
      className={`h-3 my-1 rounded-lg border-2 border-dashed transition-colors ${
        isOver ? "border-primary bg-primary/5" : "border-transparent"
      }`}
    />
  );
}

// Draggable Recipe Card Component (for ungrouped recipes)
interface DraggableRecipeCardProps {
  meal: PlannedMeal;
  recipe: Recipe;
  onDrop: (draggedMealId: string, targetMealId: string) => void;
  onOpenSwap: () => void;
  onRemove: () => void;
}

function DraggableRecipeCard({
  meal,
  recipe,
  onDrop,
  onOpenSwap,
  onRemove,
}: DraggableRecipeCardProps) {
  const [{ isDragging }, drag] = useDrag(() => ({
    type: RECIPE_CARD_TYPE,
    item: { mealId: meal.id },
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
  }));

  const [{ isOver }, drop] = useDrop(() => ({
    accept: RECIPE_CARD_TYPE,
    drop: (item: { mealId: string }) => {
      onDrop(item.mealId, meal.id);
    },
    collect: (monitor) => ({
      isOver: monitor.isOver(),
    }),
  }));

  return (
    <div
      ref={(node) => drag(drop(node))}
      className={`flex items-center gap-3 p-3 rounded-lg border transition-all cursor-move ${
        isDragging
          ? "opacity-50"
          : isOver
          ? "border-primary bg-primary/10 scale-[1.02]"
          : "border-border/50 hover:border-border"
      }`}
    >
      {hasPhoto(recipe) && (
        <RecipeImage
          recipe={recipe}
          alt={recipe.name}
          draggable={false}
          className="w-16 h-16 rounded object-cover"
        />
      )}
      <div className="flex-1 min-w-0">
        <Link
          to={`/recipes/${recipe.id}`}
          className="font-medium text-foreground hover:text-primary block truncate"
        >
          {recipe.name}
        </Link>
        <p className="text-sm text-muted-foreground">
          {formatCookingTime(recipe.cookingTime)} • {recipe.servings} servings
        </p>
      </div>
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          onClick={(e) => {
            e.stopPropagation();
            onOpenSwap();
          }}
          className="flex-shrink-0 text-muted-foreground hover:text-primary hover:bg-primary/10"
          title="Swap recipe"
        >
          <RefreshCw className="w-4 h-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          className="flex-shrink-0 text-muted-foreground hover:text-red-600 hover:bg-red-50/50"
          title="Remove recipe"
        >
          <X className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}

// Draggable Recipe Card Component (for grouped recipes)
interface DraggableGroupedRecipeCardProps {
  meal: PlannedMeal;
  recipe: Recipe;
  onDrop: (draggedMealId: string, targetMealId: string) => void;
  onOpenSwap: () => void;
  onRemove: () => void;
}

function DraggableGroupedRecipeCard({
  meal,
  recipe,
  onDrop,
  onOpenSwap,
  onRemove,
}: DraggableGroupedRecipeCardProps) {
  const [{ isDragging }, drag] = useDrag(() => ({
    type: RECIPE_CARD_TYPE,
    item: { mealId: meal.id },
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
  }));

  const [{ isOver }, drop] = useDrop(() => ({
    accept: RECIPE_CARD_TYPE,
    drop: (item: { mealId: string }) => {
      onDrop(item.mealId, meal.id);
    },
    collect: (monitor) => ({
      isOver: monitor.isOver(),
    }),
  }));

  return (
    <div
      ref={(node) => drag(drop(node))}
      className={`flex items-center gap-3 p-2 rounded-lg bg-background/60 border transition-all cursor-move ${
        isDragging
          ? "opacity-50"
          : isOver
          ? "border-primary bg-primary/10"
          : "border-border/30"
      }`}
    >
      {hasPhoto(recipe) && (
        <RecipeImage
          recipe={recipe}
          alt={recipe.name}
          draggable={false}
          className="w-12 h-12 rounded object-cover"
        />
      )}
      <div className="flex-1 min-w-0">
        <Link
          to={`/recipes/${recipe.id}`}
          className="text-sm font-medium text-foreground hover:text-primary block truncate"
        >
          {recipe.name}
        </Link>
        <p className="text-xs text-muted-foreground">
          {formatCookingTime(recipe.cookingTime)} • {recipe.servings} servings
        </p>
      </div>
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          onClick={(e) => {
            e.stopPropagation();
            onOpenSwap();
          }}
          className="flex-shrink-0 h-7 w-7 text-muted-foreground hover:text-primary hover:bg-primary/10"
          title="Swap recipe"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          className="flex-shrink-0 h-7 w-7 text-muted-foreground hover:text-red-600 hover:bg-red-50/50"
          title="Remove recipe"
        >
          <X className="w-3.5 h-3.5" />
        </Button>
      </div>
    </div>
  );
}

// Drop target for the entire "Complete Meal" group box, so dropping anywhere
// inside the group (not just precisely on a recipe row) adds the recipe to it.
interface GroupDropTargetProps {
  groupMeals: PlannedMeal[];
  onDrop: (draggedMealId: string, targetMealId: string) => void;
  children: React.ReactNode;
}

function GroupDropTarget({ groupMeals, onDrop, children }: GroupDropTargetProps) {
  const [{ isOver }, drop] = useDrop(
    () => ({
      accept: RECIPE_CARD_TYPE,
      drop: (item: { mealId: string }, monitor) => {
        // A nested recipe row's own drop target already handled it.
        if (monitor.didDrop()) return;
        onDrop(item.mealId, groupMeals[0].id);
      },
      collect: (monitor) => ({
        isOver: monitor.isOver({ shallow: true }),
      }),
    }),
    [groupMeals, onDrop]
  );

  return (
    <div
      ref={drop}
      className={`border-2 rounded-lg p-3 space-y-2 mb-3 transition-all ${
        isOver ? "border-primary bg-primary/10" : "border-primary/20 bg-primary/5"
      }`}
    >
      {children}
    </div>
  );
}

export function EditMealPlan() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [mealPlan, setMealPlan] = useState<MealPlan | null>(null);
  const [nameDraft, setNameDraft] = useState("");
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [isAddingRecipes, setIsAddingRecipes] = useState(false);

  // Swap modal state
  const [swapModalOpen, setSwapModalOpen] = useState(false);
  const [swapTargetMeal, setSwapTargetMeal] = useState<PlannedMeal | null>(null);
  const [swapSearchQuery, setSwapSearchQuery] = useState("");

  useEffect(() => {
    if (id) {
      loadData();
    }
  }, [id]);

  const loadData = async () => {
    if (!id) return;

    try {
      setIsLoading(true);
      const [planData, recipesData] = await Promise.all([
        mealPlanAPI.getById(id),
        recipeAPI.getAll(),
      ]);
      if (planData?.kind === "menu") {
        navigate(`/menus/${planData.id}`, { replace: true });
        return;
      }
      setMealPlan(planData);
      setNameDraft(planData?.name || "");
      setRecipes(recipesData);
    } catch (error) {
      console.error("Failed to load meal plan:", error);
      toast.error("Failed to load meal plan");
      navigate("/meal-plans?tab=saved");
    } finally {
      setIsLoading(false);
    }
  };

  const getRecipeById = (recipeId: string) => {
    return recipes.find((r) => r.id === recipeId);
  };

  const handleRemoveRecipe = async (mealId: string) => {
    if (!mealPlan) return;

    try {
      const updatedMeals = mealPlan.meals.filter((m) => m.id !== mealId);

      await mealPlanAPI.update(mealPlan.id, {
        meals: updatedMeals,
      });

      setMealPlan({ ...mealPlan, meals: updatedMeals });
      toast.success("Recipe removed from meal plan");
    } catch (error) {
      console.error("Failed to remove recipe:", error);
      toast.error("Failed to remove recipe");
    }
  };

  const handleAddRecipe = async (recipeId: string) => {
    if (!mealPlan) return;

    // Check if recipe is already in plan
    const alreadyExists = mealPlan.meals.some((m) => m.recipeId === recipeId);
    if (alreadyExists) {
      toast.info("Recipe is already in this meal plan");
      return;
    }

    try {
      const updatedMeals = [
        ...mealPlan.meals,
        {
          id: crypto.randomUUID(),
          recipeId,
          dayOfWeek: 0,
        },
      ];

      await mealPlanAPI.update(mealPlan.id, {
        meals: updatedMeals,
      });

      setMealPlan({ ...mealPlan, meals: updatedMeals });

      const recipe = getRecipeById(recipeId);
      toast.success(`Added "${recipe?.name}" to meal plan`);
    } catch (error) {
      console.error("Failed to add recipe:", error);
      toast.error("Failed to add recipe");
    }
  };

  const filteredRecipes = recipes.filter((recipe) =>
    recipe.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Handle opening swap modal
  const handleOpenSwapModal = (meal: PlannedMeal) => {
    setSwapTargetMeal(meal);
    setSwapSearchQuery("");
    setSwapModalOpen(true);
  };

  // Handle swapping a recipe
  const handleSwapRecipe = async (newRecipeId: string) => {
    if (!mealPlan || !swapTargetMeal) return;

    try {
      const updatedMeals = mealPlan.meals.map((m) =>
        m.id === swapTargetMeal.id ? { ...m, recipeId: newRecipeId } : m
      );

      await mealPlanAPI.update(mealPlan.id, {
        meals: updatedMeals,
      });

      setMealPlan({ ...mealPlan, meals: updatedMeals });
      setSwapModalOpen(false);
      setSwapTargetMeal(null);
      toast.success("Recipe swapped successfully");
    } catch (error) {
      console.error("Failed to swap recipe:", error);
      toast.error("Failed to swap recipe");
    }
  };

  // Get available recipes for swapping
  const getAvailableSwapRecipes = () => {
    if (!swapTargetMeal) return [];

    const currentRecipe = getRecipeById(swapTargetMeal.recipeId);

    // Filter recipes
    let availableRecipes = recipes.filter(
      (r) => r.id !== swapTargetMeal.recipeId
    );

    // If the recipe being swapped has a meal component, prioritize same meal component
    if (currentRecipe?.mealComponent) {
      availableRecipes = availableRecipes.sort((a, b) => {
        const aMatch = a.mealComponent === currentRecipe.mealComponent ? 1 : 0;
        const bMatch = b.mealComponent === currentRecipe.mealComponent ? 1 : 0;
        return bMatch - aMatch;
      });
    }

    // Filter by search query
    if (swapSearchQuery.trim()) {
      const query = swapSearchQuery.toLowerCase();
      availableRecipes = availableRecipes.filter(
        (r) =>
          r.name.toLowerCase().includes(query) ||
          r.tags.some((t) => t.toLowerCase().includes(query)) ||
          r.mealComponent?.toLowerCase().includes(query)
      );
    }

    return availableRecipes;
  };

  const availableSwapRecipes = getAvailableSwapRecipes();

  // Clean up groups with less than 2 members
  const cleanupGroups = (meals: PlannedMeal[]) => {
    const groupCounts: { [key: string]: number } = {};
    meals.forEach((m) => {
      if (m.mealGroupId) {
        groupCounts[m.mealGroupId] = (groupCounts[m.mealGroupId] || 0) + 1;
      }
    });

    return meals.map((m) => {
      if (m.mealGroupId && groupCounts[m.mealGroupId] < 2) {
        return { ...m, mealGroupId: undefined };
      }
      return m;
    });
  };

  // Handle reordering meals by dropping into zones
  const handleReorder = async (draggedMealId: string, targetIndex: number) => {
    if (!mealPlan) return;

    try {
      const draggedIndex = mealPlan.meals.findIndex((m) => m.id === draggedMealId);
      if (draggedIndex === -1) return;

      // Create a copy of the meals array
      const updatedMeals = [...mealPlan.meals];

      // Remove the dragged meal
      const [draggedMeal] = updatedMeals.splice(draggedIndex, 1);

      // Insert at the new position
      // If dragging down, targetIndex doesn't need adjustment
      // If dragging up, targetIndex is already correct
      const insertIndex = draggedIndex < targetIndex ? targetIndex - 1 : targetIndex;
      updatedMeals.splice(insertIndex, 0, draggedMeal);

      // Clean up any groups with only 1 member
      const cleanedMeals = cleanupGroups(updatedMeals);

      await mealPlanAPI.update(mealPlan.id, {
        meals: cleanedMeals,
      });

      setMealPlan({ ...mealPlan, meals: cleanedMeals });
      toast.success("Meal reordered");
    } catch (error) {
      console.error("Failed to reorder meal:", error);
      toast.error("Failed to reorder meal");
    }
  };

  // Handle dragging one recipe onto another to group them
  const handleDropRecipeOnRecipe = async (
    draggedMealId: string,
    targetMealId: string
  ) => {
    if (!mealPlan || draggedMealId === targetMealId) return;

    try {
      const draggedMeal = mealPlan.meals.find((m) => m.id === draggedMealId);
      const targetMeal = mealPlan.meals.find((m) => m.id === targetMealId);

      if (!draggedMeal || !targetMeal) return;

      // If dragging from a group to an ungrouped item, or between groups,
      // create/join the target's group
      // If target already has a group, add dragged to that group
      // If target doesn't have a group, create a new group for both
      const newGroupId = targetMeal.mealGroupId || crypto.randomUUID();

      let updatedMeals = mealPlan.meals.map((m) => {
        if (m.id === draggedMealId || m.id === targetMealId) {
          return { ...m, mealGroupId: newGroupId };
        }
        return m;
      });

      // Clean up: Remove mealGroupId from groups with only 1 member
      updatedMeals = cleanupGroups(updatedMeals);

      await mealPlanAPI.update(mealPlan.id, {
        meals: updatedMeals,
      });

      setMealPlan({ ...mealPlan, meals: updatedMeals });
      toast.success("Recipes grouped into complete meal");
    } catch (error) {
      console.error("Failed to group recipes:", error);
      toast.error("Failed to group recipes");
    }
  };

  // Handle ungrouping an entire complete meal back into individual recipes
  const handleUngroupGroup = async (mealIds: string[]) => {
    if (!mealPlan) return;

    try {
      const updatedMeals = mealPlan.meals.map((m) =>
        mealIds.includes(m.id) ? { ...m, mealGroupId: undefined } : m
      );

      await mealPlanAPI.update(mealPlan.id, {
        meals: updatedMeals,
      });

      setMealPlan({ ...mealPlan, meals: updatedMeals });
      toast.success("Meal ungrouped");
    } catch (error) {
      console.error("Failed to ungroup meal:", error);
      toast.error("Failed to ungroup meal");
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-12 sm:pt-8">
        <div className="flex flex-col items-center justify-center py-20">
          <Loader2 className="w-12 h-12 animate-spin text-primary mb-4" />
          <p className="text-muted-foreground">Loading meal plan...</p>
        </div>
      </div>
    );
  }

  if (!mealPlan) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-12 sm:pt-8">
        <div className="text-center py-20">
          <p className="text-muted-foreground">Meal plan not found</p>
          <Button
            onClick={() => navigate("/meal-plans?tab=saved")}
            className="mt-4"
          >
            Back to Meal Plans
          </Button>
        </div>
      </div>
    );
  }

  const saveName = async () => {
    if (!mealPlan) return;
    const name = nameDraft.trim();
    if (!name) {
      setNameDraft(mealPlan.name);
      return;
    }
    if (name === mealPlan.name) return;
    const previous = mealPlan.name;
    setMealPlan({ ...mealPlan, name });
    try {
      await mealPlanAPI.update(mealPlan.id, { name });
      toast.success("Renamed");
    } catch (error) {
      console.error("Failed to rename meal plan:", error);
      setMealPlan({ ...mealPlan, name: previous });
      setNameDraft(previous);
      toast.error("Couldn't rename the meal plan");
    }
  };

  const deletePlan = async () => {
    if (!mealPlan) return;
    if (!confirm(`Delete "${mealPlan.name}"? This can't be undone.`)) return;
    try {
      await mealPlanAPI.delete(mealPlan.id);
      toast.success("Meal plan deleted");
      navigate("/meal-plans");
    } catch (error) {
      console.error("Failed to delete meal plan:", error);
      toast.error("Couldn't delete the meal plan");
    }
  };

  return (
    <DndProvider backend={HTML5Backend}>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-12 sm:pt-8">
        {/* Top row: same pattern as a recipe page */}
        <div className="flex items-center justify-between mb-3 sm:mb-6">
          <Button variant="ghost" size="sm" onClick={() => navigate(`/meal-plans/${id}`)} className="rounded-lg -ml-2">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Done
          </Button>
        </div>

        {/* Name: tap to rename, saves when you leave the field or press Enter */}
        <div className="mb-6">
          <label htmlFor="plan-name" className="block text-xs font-medium text-muted-foreground mb-1">
            Name
          </label>
          <input
            id="plan-name"
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            onBlur={saveName}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              if (e.key === "Escape") {
                setNameDraft(mealPlan.name);
                (e.target as HTMLInputElement).blur();
              }
            }}
            className="w-full text-2xl font-semibold text-foreground bg-transparent border-0 border-b border-dashed border-border focus:border-primary focus:outline-none py-1"
          />
          <p className="text-sm text-muted-foreground mt-3">
            Drag a meal into a gap to reorder it, or onto another meal to group them.
          </p>
        </div>

        {/* Main Content */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column - Current Recipes */}
          <div className="lg:col-span-2 space-y-6">
            <Card className="border-border/50">
              <CardContent className="p-3 sm:p-6">
                <div className="flex items-center justify-between mb-4 px-1 sm:px-0">
                  <h2 className="text-lg font-semibold text-foreground">
                    Recipes in plan ({mealPlan.meals.length})
                  </h2>
                </div>

                <ScrollArea className="h-[calc(100vh-280px)]">
                  {/* Radix ScrollArea's viewport wrapper is display:table, which
                      sizes to content's max-content width and breaks truncation.
                      Forcing a definite width here makes it respect the container. */}
                  <div style={{ width: 1, minWidth: "100%" }}>
                  {mealPlan.meals.length > 0 ? (
                    <div className="pr-2 sm:pr-4">
                      {mealPlan.meals.map((meal, index) => {
                        const recipe = getRecipeById(meal.recipeId);
                        if (!recipe) return null;

                        const isGrouped = !!meal.mealGroupId;
                        const groupMeals = isGrouped
                          ? mealPlan.meals.filter((m) => m.mealGroupId === meal.mealGroupId)
                          : [];
                        const isFirstInGroup = isGrouped && groupMeals[0]?.id === meal.id;
                        const isLastInGroup = isGrouped && groupMeals[groupMeals.length - 1]?.id === meal.id;

                        return (
                          <div key={meal.id}>
                            {/* Drop zone before first item or before ungrouped items */}
                            {(index === 0 || !isGrouped || isFirstInGroup) && (
                              <DropZone index={index} onDrop={handleReorder} />
                            )}

                            {/* Group header (only for first item in group) */}
                            {isGrouped && isFirstInGroup && (
                              <GroupDropTarget groupMeals={groupMeals} onDrop={handleDropRecipeOnRecipe}>
                                <div className="flex items-center justify-between gap-2 mb-2">
                                  <div className="flex items-center gap-2">
                                    <UtensilsCrossed className="w-4 h-4 text-primary" />
                                    <span className="text-xs font-medium text-primary">
                                      Complete Meal
                                    </span>
                                    <span className="text-xs text-muted-foreground">
                                      ({groupMeals.length} recipes)
                                    </span>
                                  </div>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleUngroupGroup(groupMeals.map((m) => m.id));
                                    }}
                                    className="flex-shrink-0 h-6 w-6 text-muted-foreground hover:text-amber-600 hover:bg-amber-50/50"
                                    title="Ungroup meal"
                                  >
                                    <UtensilsCrossed className="w-3.5 h-3.5" />
                                  </Button>
                                </div>
                                {groupMeals.map((groupMeal) => {
                                  const groupRecipe = getRecipeById(groupMeal.recipeId);
                                  if (!groupRecipe) return null;

                                  return (
                                    <DraggableGroupedRecipeCard
                                      key={groupMeal.id}
                                      meal={groupMeal}
                                      recipe={groupRecipe}
                                      onDrop={handleDropRecipeOnRecipe}
                                      onOpenSwap={() => handleOpenSwapModal(groupMeal)}
                                      onRemove={() => handleRemoveRecipe(groupMeal.id)}
                                    />
                                  );
                                })}
                              </GroupDropTarget>
                            )}

                            {/* Ungrouped meal card */}
                            {!isGrouped && (
                              <div className="mb-3">
                                <DraggableRecipeCard
                                  meal={meal}
                                  recipe={recipe}
                                  onDrop={handleDropRecipeOnRecipe}
                                  onOpenSwap={() => handleOpenSwapModal(meal)}
                                  onRemove={() => handleRemoveRecipe(meal.id)}
                                />
                              </div>
                            )}

                            {/* Drop zone after last item or after ungrouped/last-in-group items */}
                            {(index === mealPlan.meals.length - 1 || !isGrouped || isLastInGroup) && (
                              <DropZone index={index + 1} onDrop={handleReorder} />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-12">
                      <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center mb-4">
                        <UtensilsCrossed className="w-7 h-7 text-muted-foreground" />
                      </div>
                      <p className="text-sm text-muted-foreground mb-4">
                        No recipes in this plan yet
                      </p>
                      <p className="text-xs text-muted-foreground text-center max-w-xs">
                        Add recipes from the panel on the right to get started
                      </p>
                    </div>
                  )}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>
          </div>

          {/* Right Column - Add Recipes */}
          <div className="lg:col-span-1">
            <Card className="border-border/50 sticky top-8">
              <CardContent className="p-6">
                <div className="flex items-center gap-2 mb-4">
                  <Plus className="w-5 h-5 text-primary" />
                  <h2 className="text-lg font-semibold text-foreground">
                    Add Recipes
                  </h2>
                </div>

                <div className="mb-4">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search recipes..."
                      className="pl-9 bg-card border-border/50"
                    />
                  </div>
                </div>

                <ScrollArea className="h-[calc(100vh-340px)]">
                  <div style={{ width: 1, minWidth: "100%" }}>
                  {filteredRecipes.length > 0 ? (
                    <div className="space-y-2 pr-4">
                      {filteredRecipes.map((recipe) => {
                        const isInPlan = mealPlan.meals.some(
                          (m) => m.recipeId === recipe.id
                        );

                        return (
                          <button
                            key={recipe.id}
                            onClick={() => !isInPlan && handleAddRecipe(recipe.id)}
                            disabled={isInPlan}
                            className={`w-full flex items-center gap-3 p-3 rounded-lg border transition-all text-left ${
                              isInPlan
                                ? "border-primary/20 bg-primary/5 cursor-not-allowed"
                                : "border-border/50 hover:border-primary/30 hover:bg-accent"
                            }`}
                          >
                            {hasPhoto(recipe) && (
                              <RecipeImage
                                recipe={recipe}
                                alt={recipe.name}
                                className="w-12 h-12 rounded object-cover"
                              />
                            )}
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-foreground truncate">
                                {recipe.name}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {formatCookingTime(recipe.cookingTime)}
                              </p>
                            </div>
                            {isInPlan && (
                              <Check className="w-4 h-4 text-primary flex-shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-12">
                      <p className="text-sm text-muted-foreground">
                        {searchQuery ? "No recipes found" : "No recipes available"}
                      </p>
                    </div>
                  )}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Swap Recipe Modal */}
        <Dialog open={swapModalOpen} onOpenChange={setSwapModalOpen}>
          <DialogContent className="sm:max-w-2xl max-h-[80vh] flex flex-col overflow-hidden">
            <DialogHeader className="flex-shrink-0">
              <DialogTitle className="flex items-center gap-2">
                <RefreshCw className="w-5 h-5 text-primary" />
                Swap Recipe
              </DialogTitle>
              <DialogDescription>
                Select a new recipe to replace the current one in the meal plan.
              </DialogDescription>
            </DialogHeader>

            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
              {/* Search for new recipe */}
              <div className="mb-4 flex-shrink-0">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    value={swapSearchQuery}
                    onChange={(e) => setSwapSearchQuery(e.target.value)}
                    placeholder="Search recipes..."
                    className="pl-9 bg-card border-border/50"
                  />
                </div>
              </div>

              <ScrollArea className="flex-1 pr-3">
                <div style={{ width: 1, minWidth: "100%" }}>
                {availableSwapRecipes.length > 0 ? (
                  <div className="space-y-2">
                    {availableSwapRecipes.map((recipe) => {
                      return (
                        <button
                          key={recipe.id}
                          onClick={() => handleSwapRecipe(recipe.id)}
                          className="w-full flex items-center gap-3 p-3 rounded-lg border border-border/50 hover:border-primary/30 hover:bg-accent transition-all text-left"
                        >
                          {hasPhoto(recipe) && (
                            <RecipeImage
                              recipe={recipe}
                              alt={recipe.name}
                              className="w-16 h-16 rounded object-cover"
                            />
                          )}
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-foreground truncate">
                              {recipe.name}
                            </p>
                            <p className="text-sm text-muted-foreground">
                              {formatCookingTime(recipe.cookingTime)} •{" "}
                              {recipe.servings} servings
                            </p>
                            {recipe.tags.length > 0 && (
                              <div className="flex gap-1 mt-1">
                                {recipe.tags.slice(0, 2).map((tag) => (
                                  <Badge
                                    key={tag}
                                    variant="outline"
                                    className="text-xs border-border/50"
                                  >
                                    {tagLabel(tag)}
                                  </Badge>
                                ))}
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-12">
                    <p className="text-sm text-muted-foreground">
                      {swapSearchQuery
                        ? "No recipes found"
                        : "No recipes available"}
                    </p>
                  </div>
                )}
                </div>
              </ScrollArea>
            </div>
          </DialogContent>
        </Dialog>
        {/* Delete lives here, away from everyday buttons (same as editing a recipe) */}
        <div className="mt-10 pt-6 border-t border-border/60">
          <Button
            onClick={deletePlan}
            variant="ghost"
            className="text-muted-foreground hover:text-red-600 hover:bg-red-50/50 rounded-xl"
          >
            <Trash2 className="w-4 h-4 mr-2" />
            Delete meal plan
          </Button>
        </div>
      </div>
    </DndProvider>
  );
}
