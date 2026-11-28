import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { mealPlanAPI, recipeAPI } from "../services/api";
import { MealPlan, MenuBoard as Board, MenuItem, MenuSection, Recipe } from "../types";
import { Card, CardContent } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Textarea } from "../components/ui/textarea";
import { Label } from "../components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "../components/ui/dialog";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "../components/ui/dropdown-menu";
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  ChevronRight,
  ImagePlus,
  Loader2,
  MoreHorizontal,
  NotebookPen,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { compressImage } from "../utils/imageCompression";
import { RecipeImage } from "../components/RecipeImage";
import { hasPhoto } from "../services/recipeImages";
import { formatCookingTime } from "../utils/formatTime";
import { countMenuItems, formatMenuDate } from "../utils/menu";

const SECTION_SUGGESTIONS = ["Mains", "Sides", "Drinks", "Dessert"];

const newId = () => crypto.randomUUID();

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ---------- Recipe picker ----------

function RecipePicker({
  open,
  onOpenChange,
  recipes,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recipes: Recipe[];
  onPick: (recipe: Recipe) => void;
}) {
  const [query, setQuery] = useState("");
  useEffect(() => {
    if (open) setQuery("");
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? recipes.filter((r) => r.name.toLowerCase().includes(q)) : recipes;
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [query, recipes]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Pick a recipe</DialogTitle>
        </DialogHeader>
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search your recipes"
            className="pl-9"
            autoFocus
          />
        </div>
        <div className="flex-1 overflow-y-auto -mx-2 min-h-0">
          {results.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">No recipes found</p>
          ) : (
            results.map((recipe) => (
              <button
                key={recipe.id}
                type="button"
                onClick={() => onPick(recipe)}
                className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50 text-left"
              >
                {hasPhoto(recipe) ? (
                  <RecipeImage recipe={recipe} alt="" className="w-10 h-10 rounded object-cover shrink-0" />
                ) : (
                  <div className="w-10 h-10 rounded bg-muted/50 flex items-center justify-center shrink-0">
                    <BookOpen className="w-4 h-4 text-muted-foreground" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{recipe.name}</p>
                  <p className="text-xs text-muted-foreground">{formatCookingTime(recipe.cookingTime)}</p>
                </div>
              </button>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---------- Photos (shared by items and sections) ----------

function PhotoGrid({ photos, onChange }: { photos: string[]; onChange: (photos: string[]) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [isAdding, setIsAdding] = useState(false);

  const handleFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;
    setIsAdding(true);
    try {
      const added: string[] = [];
      for (const file of files) {
        const raw = await readFileAsDataUrl(file);
        // Small on purpose: these are reminders (a brand, a package), and they
        // load with the whole list of plans.
        added.push(await compressImage(raw, 480, 480, 0.6));
      }
      onChange([...photos, ...added]);
    } catch (error) {
      console.error("Failed to add photo", error);
      toast.error("Couldn't add that photo");
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <div>
      <Label className="mb-2 block">Photos</Label>
      <div className="grid grid-cols-4 gap-2">
        {photos.map((photo, index) => (
          <div key={index} className="relative aspect-square">
            <img src={photo} alt="" className="w-full h-full object-cover rounded-lg" />
            <button
              type="button"
              aria-label="Remove photo"
              onClick={() => onChange(photos.filter((_, i) => i !== index))}
              className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-card border border-border shadow-sm flex items-center justify-center text-muted-foreground hover:text-foreground"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={isAdding}
          className="aspect-square rounded-lg border-2 border-dashed border-border/70 flex flex-col items-center justify-center gap-1 text-muted-foreground hover:border-primary/40 hover:text-primary transition-colors"
        >
          {isAdding ? <Loader2 className="w-5 h-5 animate-spin" /> : <ImagePlus className="w-5 h-5" />}
          <span className="text-[11px]">Add</span>
        </button>
      </div>
      <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={handleFiles} />
    </div>
  );
}

// ---------- Section editor (name, note, photos) ----------

function SectionEditor({
  section,
  onChange,
  onDelete,
  onClose,
}: {
  section: MenuSection | null;
  onChange: (section: MenuSection) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog open={!!section} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="sm:max-w-md max-h-[90vh] overflow-y-auto"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Edit section</DialogTitle>
          <DialogDescription className="sr-only">Change the name, note or photos</DialogDescription>
        </DialogHeader>
        {section && (
          <div className="space-y-5">
            <div>
              <Label htmlFor="menu-section-title">Name</Label>
              <Input
                id="menu-section-title"
                value={section.title}
                onChange={(e) => onChange({ ...section, title: e.target.value })}
                placeholder="e.g. Broth"
              />
            </div>
            <div>
              <Label htmlFor="menu-section-note">Note</Label>
              <Textarea
                id="menu-section-note"
                value={section.note || ""}
                onChange={(e) => onChange({ ...section, note: e.target.value || undefined })}
                placeholder="Anything about this part of the meal…"
                rows={3}
              />
            </div>
            <PhotoGrid
              photos={section.photos || []}
              onChange={(photos) => onChange({ ...section, photos: photos.length ? photos : undefined })}
            />
            <div className="flex items-center justify-between pt-2">
              <Button variant="ghost" onClick={onDelete} className="text-red-600 hover:text-red-600 -ml-2">
                <Trash2 className="w-4 h-4 mr-2" />
                Delete section
              </Button>
              <Button onClick={onClose} className="rounded-lg">
                Done
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ---------- Item editor ----------

function ItemEditor({
  item,
  recipe,
  onChange,
  onDelete,
  onClose,
  onPickRecipe,
}: {
  item: MenuItem | null;
  recipe?: Recipe;
  onChange: (item: MenuItem) => void;
  onDelete: () => void;
  onClose: () => void;
  onPickRecipe: () => void;
}) {
  return (
    <Dialog open={!!item} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="sm:max-w-md max-h-[90vh] overflow-y-auto"
        // Opening an item is mostly to look at it; don't pop up the keyboard.
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Edit item</DialogTitle>
          <DialogDescription className="sr-only">Change the name, note, photos or recipe</DialogDescription>
        </DialogHeader>
        {item && (
          <div className="space-y-5">
            <div>
              <Label htmlFor="menu-item-text">Name</Label>
              <Input
                id="menu-item-text"
                value={item.text}
                onChange={(e) => onChange({ ...item, text: e.target.value })}
                placeholder="e.g. Karaage"
              />
            </div>

            <div>
              <Label htmlFor="menu-item-note">Note</Label>
              <Textarea
                id="menu-item-note"
                value={item.note || ""}
                onChange={(e) => onChange({ ...item, note: e.target.value || undefined })}
                placeholder="Where to buy, which brand, how much…"
                rows={3}
              />
            </div>

            <PhotoGrid
              photos={item.photos || []}
              onChange={(photos) => onChange({ ...item, photos: photos.length ? photos : undefined })}
            />

            <div>
              <Label className="mb-2 block">Recipe</Label>
              {item.recipeId ? (
                <div className="flex items-center gap-3 rounded-lg border border-border/50 p-2">
                  {recipe && hasPhoto(recipe) ? (
                    <RecipeImage recipe={recipe} alt="" className="w-10 h-10 rounded object-cover shrink-0" />
                  ) : (
                    <div className="w-10 h-10 rounded bg-muted/50 flex items-center justify-center shrink-0">
                      <BookOpen className="w-4 h-4 text-muted-foreground" />
                    </div>
                  )}
                  <Link
                    to={`/recipes/${item.recipeId}`}
                    className="flex-1 min-w-0 text-sm font-medium text-foreground hover:text-primary truncate"
                  >
                    {recipe?.name || "Recipe"}
                  </Link>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onChange({ ...item, recipeId: undefined })}
                    className="text-muted-foreground"
                  >
                    Unlink
                  </Button>
                </div>
              ) : (
                <Button variant="outline" onClick={onPickRecipe} className="w-full rounded-lg">
                  <BookOpen className="w-4 h-4 mr-2" />
                  Link a recipe
                </Button>
              )}
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button variant="ghost" onClick={onDelete} className="text-red-600 hover:text-red-600 -ml-2">
                <Trash2 className="w-4 h-4 mr-2" />
                Delete
              </Button>
              <Button onClick={onClose} className="rounded-lg">
                Done
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ---------- One section ----------

function SectionCard({
  section,
  recipesById,
  onRename,
  onEdit,
  onDelete,
  onAddItem,
  onOpenItem,
  onPickRecipe,
}: {
  section: MenuSection;
  recipesById: Map<string, Recipe>;
  onRename: (title: string) => void;
  onEdit: () => void;
  onDelete: () => void;
  onAddItem: (text: string) => void;
  onOpenItem: (itemId: string) => void;
  onPickRecipe: () => void;
}) {
  const [draft, setDraft] = useState("");

  const add = () => {
    const text = draft.trim();
    if (!text) return;
    onAddItem(text);
    setDraft("");
  };

  return (
    <Card className="border-border/50">
      <CardContent className="p-4 sm:p-5">
        <div className="flex items-center gap-2 mb-2">
          <input
            value={section.title}
            onChange={(e) => onRename(e.target.value)}
            placeholder="Section name"
            aria-label="Section name"
            className="flex-1 min-w-0 bg-transparent text-xs font-semibold uppercase tracking-wide text-muted-foreground placeholder:text-muted-foreground/50 outline-none focus:text-foreground"
          />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Section actions"
                className="w-8 h-8 -mr-2 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-40">
              <DropdownMenuItem onSelect={onEdit}>
                <Pencil className="w-4 h-4 mr-2" />
                {section.note || section.photos?.length ? "Edit note or photos" : "Add note or photos"}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onDelete} className="text-red-600 focus:text-red-600">
                <Trash2 className="w-4 h-4 mr-2" /> Delete section
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {(section.note || (section.photos && section.photos.length > 0)) && (
          <button type="button" onClick={onEdit} className="w-full text-left mb-3 space-y-2">
            {section.note && (
              <p className="text-sm text-muted-foreground whitespace-pre-wrap">{section.note}</p>
            )}
            {section.photos && section.photos.length > 0 && (
              <div className="flex gap-2 overflow-x-auto">
                {section.photos.map((photo, index) => (
                  <img key={index} src={photo} alt="" className="w-16 h-16 rounded-lg object-cover shrink-0" />
                ))}
              </div>
            )}
          </button>
        )}

        {section.items.length > 0 && (
          <ul className="-mx-2 mb-2">
            {section.items.map((item) => {
              const recipe = item.recipeId ? recipesById.get(item.recipeId) : undefined;
              const photos = item.photos || [];
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onOpenItem(item.id)}
                    className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50 text-left group"
                  >
                    {recipe && hasPhoto(recipe) ? (
                      <RecipeImage recipe={recipe} alt="" className="w-11 h-11 rounded-lg object-cover shrink-0" />
                    ) : photos[0] ? (
                      <img src={photos[0]} alt="" className="w-11 h-11 rounded-lg object-cover shrink-0" />
                    ) : null}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground break-words">
                        {item.text || recipe?.name || "Untitled"}
                      </p>
                      {item.note && (
                        <p className="text-xs text-muted-foreground line-clamp-2 whitespace-pre-wrap">{item.note}</p>
                      )}
                      {(recipe || photos.length > 1) && (
                        <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-2">
                          {recipe && (
                            <span className="inline-flex items-center gap-1 text-primary">
                              <BookOpen className="w-3 h-3" /> Recipe
                            </span>
                          )}
                          {photos.length > 1 && <span>{photos.length} photos</span>}
                        </p>
                      )}
                    </div>
                    <ChevronRight className="w-4 h-4 text-muted-foreground/50 group-hover:text-muted-foreground shrink-0" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
          className="flex items-center gap-2"
        >
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={add}
            placeholder="Add an item"
            className="bg-card border-border/50"
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={onPickRecipe}
            title="Add a recipe"
            aria-label="Add a recipe"
            className="rounded-lg shrink-0"
          >
            <BookOpen className="w-4 h-4" />
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

// ---------- Page ----------

type PickerTarget = { kind: "add"; sectionId: string } | { kind: "link"; itemId: string };

export function MenuBoard() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [plan, setPlan] = useState<MealPlan | null>(null);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [openItemId, setOpenItemId] = useState<string | null>(null);
  const [openSectionId, setOpenSectionId] = useState<string | null>(null);
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);
  const dateRef = useRef<HTMLInputElement>(null);

  // Autosave: edits land in state right away and are sent a moment later.
  const pending = useRef<Partial<MealPlan> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const updates = pending.current;
    pending.current = null;
    if (!updates || !id) return;
    try {
      await mealPlanAPI.update(id, updates);
    } catch (error) {
      console.error("Failed to save menu", error);
      toast.error("Couldn't save your changes. Check your connection.");
    }
  };

  useEffect(() => {
    return () => {
      flush();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!id) return;
    (async () => {
      try {
        setIsLoading(true);
        const [planData, recipeData] = await Promise.all([mealPlanAPI.getById(id), recipeAPI.getAll()]);
        if (planData && planData.kind !== "menu") {
          navigate(`/meal-plans/${id}`, { replace: true });
          return;
        }
        setPlan(planData ? { ...planData, menu: planData.menu || { sections: [] } } : null);
        setRecipes(recipeData);
      } catch (error) {
        console.error("Failed to load menu", error);
        toast.error("Failed to load menu");
      } finally {
        setIsLoading(false);
      }
    })();
  }, [id]);

  const recipesById = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes]);

  const save = (updates: Partial<MealPlan>) => {
    setPlan((prev) => (prev ? { ...prev, ...updates } : prev));
    pending.current = { ...(pending.current || {}), ...updates };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 600);
  };

  const board: Board = plan?.menu || { sections: [] };
  const setBoard = (next: Board) => save({ menu: next });

  const updateSection = (sectionId: string, fn: (s: MenuSection) => MenuSection) =>
    setBoard({ ...board, sections: board.sections.map((s) => (s.id === sectionId ? fn(s) : s)) });

  const addSection = (title = "") =>
    setBoard({ ...board, sections: [...board.sections, { id: newId(), title, items: [] }] });

  const deleteSection = (section: MenuSection) => {
    setOpenSectionId(null);
    if (section.items.length > 0 && !confirm(`Delete "${section.title || "this section"}" and its ${section.items.length} ${section.items.length === 1 ? "item" : "items"}?`)) {
      return;
    }
    setBoard({ ...board, sections: board.sections.filter((s) => s.id !== section.id) });
  };

  const addItem = (sectionId: string, item: Omit<MenuItem, "id">) =>
    updateSection(sectionId, (s) => ({ ...s, items: [...s.items, { id: newId(), ...item }] }));

  const updateItem = (item: MenuItem) =>
    setBoard({
      ...board,
      sections: board.sections.map((s) => ({ ...s, items: s.items.map((i) => (i.id === item.id ? item : i)) })),
    });

  const deleteItem = (itemId: string) => {
    setOpenItemId(null);
    setBoard({ ...board, sections: board.sections.map((s) => ({ ...s, items: s.items.filter((i) => i.id !== itemId) })) });
  };

  const openItem = board.sections.flatMap((s) => s.items).find((i) => i.id === openItemId) || null;

  const handlePick = (recipe: Recipe) => {
    if (!pickerTarget) return;
    if (pickerTarget.kind === "add") {
      addItem(pickerTarget.sectionId, { text: recipe.name, recipeId: recipe.id });
    } else if (openItem) {
      updateItem({ ...openItem, text: openItem.text.trim() ? openItem.text : recipe.name, recipeId: recipe.id });
    }
    setPickerTarget(null);
  };

  const handleDeleteMenu = async () => {
    if (!plan) return;
    if (!confirm(`Delete "${plan.name || "this menu"}"? This can't be undone.`)) return;
    try {
      pending.current = null;
      if (timer.current) clearTimeout(timer.current);
      await mealPlanAPI.delete(plan.id);
      toast.success("Menu deleted");
      navigate("/meal-plans");
    } catch (error) {
      console.error("Failed to delete menu", error);
      toast.error("Failed to delete menu");
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-12 h-12 animate-spin text-primary" />
      </div>
    );
  }

  if (!plan) {
    return (
      <div className="text-center py-20">
        <p className="text-muted-foreground">Menu not found</p>
        <Button onClick={() => navigate("/meal-plans")} className="mt-4">
          Back to Meal plans
        </Button>
      </div>
    );
  }

  const itemCount = countMenuItems(plan);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-12 sm:pt-8">
      {/* Top row: same pattern as a meal plan (Back left, actions right) */}
      <div className="flex items-center justify-between mb-3 sm:mb-6">
        <Button variant="ghost" size="sm" onClick={() => navigate("/meal-plans")} className="rounded-lg -ml-2">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="rounded-lg" aria-label="More actions">
              <MoreHorizontal className="w-5 h-5 text-muted-foreground" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-40">
            <DropdownMenuItem onSelect={handleDeleteMenu} className="text-red-600 focus:text-red-600">
              <Trash2 className="w-4 h-4 mr-2" /> Delete menu
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Title + date */}
      <div className="mb-6">
        <input
          value={plan.name}
          onChange={(e) => save({ name: e.target.value })}
          placeholder="Name this menu"
          aria-label="Menu name"
          autoFocus={!plan.name && board.sections.length === 0}
          className="w-full bg-transparent text-2xl font-semibold text-foreground placeholder:text-muted-foreground/50 outline-none mb-1"
        />
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span>
            {itemCount} {itemCount === 1 ? "item" : "items"}
          </span>
          <span>·</span>
          <label className="relative inline-flex items-center gap-1.5 text-sm font-normal cursor-pointer hover:text-foreground">
            <CalendarDays className="w-3.5 h-3.5" />
            {board.date ? formatMenuDate(board.date) : "Add a date"}
            <input
              ref={dateRef}
              type="date"
              value={board.date || ""}
              onChange={(e) => setBoard({ ...board, date: e.target.value || undefined })}
              onClick={() => dateRef.current?.showPicker?.()}
              className="absolute inset-0 opacity-0 cursor-pointer"
              aria-label="Date"
            />
          </label>
          {board.date && (
            <button
              type="button"
              onClick={() => setBoard({ ...board, date: undefined })}
              aria-label="Clear date"
              className="hover:text-foreground"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Sections */}
      {board.sections.length === 0 ? (
        <Card className="border-border/50 mb-6">
          <CardContent className="py-12 text-center">
            <h3 className="text-base font-semibold text-foreground mb-1">What's on the menu?</h3>
            <p className="text-sm text-muted-foreground mb-5">Start with a section. You can rename it anytime.</p>
            <div className="flex flex-wrap justify-center gap-2">
              {SECTION_SUGGESTIONS.map((title) => (
                <Button key={title} variant="outline" size="sm" onClick={() => addSection(title)} className="rounded-full">
                  <Plus className="w-3.5 h-3.5" />
                  {title}
                </Button>
              ))}
              <Button variant="outline" size="sm" onClick={() => addSection("")} className="rounded-full">
                <Plus className="w-3.5 h-3.5" />
                Your own
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 items-start mb-4">
          {board.sections.map((section) => (
            <SectionCard
              key={section.id}
              section={section}
              recipesById={recipesById}
              onRename={(title) => updateSection(section.id, (s) => ({ ...s, title }))}
              onEdit={() => setOpenSectionId(section.id)}
              onDelete={() => deleteSection(section)}
              onAddItem={(text) => addItem(section.id, { text })}
              onOpenItem={setOpenItemId}
              onPickRecipe={() => setPickerTarget({ kind: "add", sectionId: section.id })}
            />
          ))}
        </div>
      )}

      {board.sections.length > 0 && (
        <Button variant="outline" onClick={() => addSection("")} className="rounded-lg mb-6">
          <Plus className="w-4 h-4 mr-2" />
          Add section
        </Button>
      )}

      {/* Notes, same as a weekly plan */}
      <Card className="border-border/50">
        <CardContent className="p-4">
          <div className="flex items-center gap-2 text-sm font-medium text-foreground mb-2">
            <NotebookPen className="w-4 h-4 text-primary" />
            Notes
          </div>
          <Textarea
            value={plan.notes || ""}
            onChange={(e) => save({ notes: e.target.value || undefined })}
            placeholder="Guests, timing, what to prep the day before…"
            className="text-sm min-h-[70px] bg-card"
          />
        </CardContent>
      </Card>

      <SectionEditor
        section={board.sections.find((s) => s.id === openSectionId) || null}
        onChange={(next) => updateSection(next.id, () => next)}
        onDelete={() => {
          const section = board.sections.find((s) => s.id === openSectionId);
          if (section) deleteSection(section);
        }}
        onClose={() => setOpenSectionId(null)}
      />

      <ItemEditor
        item={openItem}
        recipe={openItem?.recipeId ? recipesById.get(openItem.recipeId) : undefined}
        onChange={updateItem}
        onDelete={() => openItem && deleteItem(openItem.id)}
        onClose={() => setOpenItemId(null)}
        onPickRecipe={() => openItem && setPickerTarget({ kind: "link", itemId: openItem.id })}
      />

      <RecipePicker
        open={!!pickerTarget}
        onOpenChange={(open) => !open && setPickerTarget(null)}
        recipes={recipes}
        onPick={handlePick}
      />
    </div>
  );
}
