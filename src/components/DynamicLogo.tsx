import { motion } from "framer-motion";
import { useTheme } from "@/components/ThemeProvider";
import logo from "@/assets/logo.png";
import logoLight from "@/assets/logo-light.png";
import { cn } from "@/lib/utils";

interface LogoProps {
  className?: string;
  lightHeightClass?: string;
  darkHeightClass?: string;
  forceTheme?: "light" | "dark";
}

/**
 * A specialized logo component that handles the cross-fade animation between
 * light and dark theme logos, while also compensating for different aspect ratios.
 */
export const DynamicLogo = ({ 
  className, 
  lightHeightClass = "h-6 sm:h-7", 
  darkHeightClass,
  forceTheme
}: LogoProps) => {
  const { theme: globalTheme } = useTheme();
  const theme = forceTheme || globalTheme;
  const isDark = theme === "dark" || theme === "dark-green";
  const resolvedDarkClass = darkHeightClass || lightHeightClass;

  return (
    <div className={cn("relative inline-flex items-center", className)}>
      {/* Light Theme Logo */}
      <motion.img
        src={logo}
        alt="Xplorwing"
        initial={false}
        animate={{ opacity: isDark ? 0 : 1 }}
        transition={{ duration: 0.4, ease: "easeInOut" }}
        className={cn("w-auto max-h-[50px] object-contain", lightHeightClass, isDark && "pointer-events-none")}
      />
      
      {/* Dark Theme Logo (Overlaid) */}
      <motion.img
        src={logoLight}
        alt="Xplorwing"
        initial={false}
        animate={{ opacity: isDark ? 1 : 0 }}
        transition={{ duration: 0.4, ease: "easeInOut" }}
        className={cn(
          "absolute inset-0 m-auto w-auto max-h-[50px] object-contain", 
          resolvedDarkClass, 
          !isDark && "pointer-events-none"
        )}
      />
    </div>
  );
};
