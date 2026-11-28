import { useState, type ComponentType } from "react";
import { useNavigate } from "react-router";
import { Button } from "../components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "../components/ui/dialog";
import { Plus, Sparkles, Shuffle, PenLine, CalendarDays, PartyPopper, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { mealPlanAPI } from "../services/api";
import { SavedPlans } from "./SavedPlans";
import { TinderStyle } from "./TinderStyle";
import { MealPlanner } from "./MealPlanner";

// One choice in the Add Meal Plan dialog. Same look for every option.
function OptionCard({
  icon: Icon,
  title,
  description,
  onClick,
  disabled,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  description: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="group relative overflow-hidden rounded-xl border-2 border-border/50 hover:border-primary/40 bg-card hover:bg-primary/5 p-6 text-left transition-all disabled:opacity-60 disabled:cursor-not-allowed"
    >
      <div className="flex items-start gap-4">
        <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
          <Icon className="w-6 h-6 text-primary" />
        </div>
        <div className="flex-1">
          <h3 className="text-lg font-semibold text-foreground mb-1 group-hover:text-primary transition-colors">
            {title}
          </h3>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
      </div>
    </button>
  );
}

export function MealPlans() {
  const navigate = useNavigate();
  const [showGenerateDialog, setShowGenerateDialog] = useState(false);
  const [showTinderFullscreen, setShowTinderFullscreen] = useState(false);
  const [showRouletteFullscreen, setShowRouletteFullscreen] = useState(false);
  const [isCreatingManualPlan, setIsCreatingManualPlan] = useState(false);
  const [isCreatingMenu, setIsCreatingMenu] = useState(false);
  const [addStep, setAddStep] = useState<"choose" | "weekly">("choose");

  // A menu is a free-form board for one occasion (a brunch, hot pot night, a
  // holiday): sections of ideas that recipes can be pulled into over time.
  const handleCreateMenu = async () => {
    try {
      setIsCreatingMenu(true);
      const newPlan = await mealPlanAPI.create({
        name: "",
        kind: "menu",
        menu: { sections: [] },
        rules: {
          allergyFriendlyOnly: false,
          highProtein: false,
          preferredCookingMethods: [],
          mealsPerWeek: 0,
          requiredTags: [],
          excludedTags: [],
        },
        meals: [],
      });
      setShowGenerateDialog(false);
      setAddStep("choose");
      navigate(`/menus/${newPlan.id}`);
    } catch (error) {
      console.error("Failed to create menu:", error);
      toast.error("Failed to create menu");
    } finally {
      setIsCreatingMenu(false);
    }
  };

  const handleCreateManualPlan = async () => {
    try {
      setIsCreatingManualPlan(true);
      const dateStr = new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });

      const newPlan = await mealPlanAPI.create({
        name: `Meal Plan - ${dateStr}`,
        rules: {
          allergyFriendlyOnly: false,
          highProtein: false,
          preferredCookingMethods: [],
          mealsPerWeek: 0,
          requiredTags: [],
          excludedTags: [],
        },
        meals: [],
      });

      setShowGenerateDialog(false);
      navigate(`/edit-meal-plan/${newPlan.id}`);
    } catch (error) {
      console.error("Failed to create meal plan:", error);
      toast.error("Failed to create meal plan");
    } finally {
      setIsCreatingManualPlan(false);
    }
  };

  return (
    <>
      {/* Full-screen Tinder Modal - completely covers everything including nav */}
      {showTinderFullscreen && (
        <div className="fixed inset-0 bg-background z-[100] overflow-y-auto">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-12 sm:pt-8">
            <TinderStyle onClose={() => setShowTinderFullscreen(false)} />
          </div>
        </div>
      )}

      {/* Full-screen Roulette Modal - completely covers everything including nav */}
      {showRouletteFullscreen && (
        <div className="fixed inset-0 bg-background z-[100] overflow-y-auto">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-12 sm:pt-8">
            <MealPlanner onClose={() => setShowRouletteFullscreen(false)} />
          </div>
        </div>
      )}

      {/* Main Content - Saved Plans by default */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-12 sm:pt-8">
        {/* Header with Generate Button */}
        <div className="mb-8 flex items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold text-foreground">Meal plans</h1>
          <Button
            onClick={() => setShowGenerateDialog(true)}
            className="bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg shrink-0"
          >
            <Plus className="w-4 h-4 sm:mr-2" />
            <span className="hidden sm:inline">Add Meal Plan</span>
            <span className="sm:hidden">Add</span>
          </Button>
        </div>

        {/* Saved Plans Content */}
        <SavedPlans />
      </div>

      {/* Add Meal Plan Dialog: first weekly vs special occasion, then how */}
      <Dialog
        open={showGenerateDialog}
        onOpenChange={(open) => {
          setShowGenerateDialog(open);
          if (!open) setAddStep("choose");
        }}
      >
        <DialogContent className="sm:max-w-md">
          {addStep === "choose" ? (
            <>
              <DialogHeader>
                <DialogTitle>Add Meal Plan</DialogTitle>
                <DialogDescription>What are you planning?</DialogDescription>
              </DialogHeader>
              <div className="grid gap-4">
                <OptionCard
                  icon={CalendarDays}
                  title="Weekly Meal Plan"
                  description="Your everyday meals for the week. Pick recipes yourself or get a little help."
                  onClick={() => setAddStep("weekly")}
                />
                <OptionCard
                  icon={PartyPopper}
                  title="Special Occasion"
                  description="A holiday, brunch or hot pot night. Jot down ideas and add recipes as you find them."
                  onClick={handleCreateMenu}
                  disabled={isCreatingMenu}
                />
              </div>
            </>
          ) : (
            <>
              <DialogHeader>
                <button
                  type="button"
                  onClick={() => setAddStep("choose")}
                  className="self-start -ml-1 mb-1 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
                <DialogTitle>Weekly Meal Plan</DialogTitle>
                <DialogDescription>Pick how you'd like to build it</DialogDescription>
              </DialogHeader>
              <div className="grid gap-4">
                <OptionCard
                  icon={PenLine}
                  title="Manually Create"
                  description="Start with a blank meal plan and add recipes yourself."
                  onClick={handleCreateManualPlan}
                  disabled={isCreatingManualPlan}
                />
                <OptionCard
                  icon={Sparkles}
                  title="Tinder Style"
                  description="Swipe through recipes one by one. Like what you want, skip what you don't."
                  onClick={() => {
                    setShowGenerateDialog(false);
                    setAddStep("choose");
                    setShowTinderFullscreen(true);
                  }}
                />
                <OptionCard
                  icon={Shuffle}
                  title="Roulette Style"
                  description="Set your preferences and let AI generate a complete meal plan for you."
                  onClick={() => {
                    setShowGenerateDialog(false);
                    setAddStep("choose");
                    setShowRouletteFullscreen(true);
                  }}
                />
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}