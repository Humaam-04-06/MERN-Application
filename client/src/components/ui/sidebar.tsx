"use client";
import { IconMenu2, IconX } from "@tabler/icons-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { Link, useInRouterContext } from "react-router-dom";
import { cn } from "../../lib/cn.js";
import { sanitizeNavUrl } from "../../lib/sanitizeUrl.js";

interface Links {
  label: string;
  href: string;
  icon: React.JSX.Element | React.ReactNode;
  onClick?: (event: React.MouseEvent) => void;
}

interface SidebarContextProps {
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
  animate: boolean;
}

const SidebarContext = createContext<SidebarContextProps | undefined>(
  undefined
);

export const useSidebar = () => {
  const context = useContext(SidebarContext);
  if (!context) {
    throw new Error("useSidebar must be used within a SidebarProvider");
  }
  return context;
};

export const SidebarProvider = ({
  children,
  open: openProp,
  setOpen: setOpenProp,
  animate = true,
}: {
  children: React.ReactNode;
  open?: boolean;
  setOpen?: React.Dispatch<React.SetStateAction<boolean>>;
  animate?: boolean;
}) => {
  const [openState, setOpenState] = useState(false);

  const open = openProp !== undefined ? openProp : openState;
  const setOpen = setOpenProp !== undefined ? setOpenProp : setOpenState;

  return (
    <MotionConfig reducedMotion="user">
      <SidebarContext.Provider value={{ open, setOpen, animate: animate }}>
        {children}
      </SidebarContext.Provider>
    </MotionConfig>
  );
};

export const Sidebar = ({
  children,
  open,
  setOpen,
  animate,
}: {
  children: React.ReactNode;
  open?: boolean;
  setOpen?: React.Dispatch<React.SetStateAction<boolean>>;
  animate?: boolean;
}) => {
  return (
    <SidebarProvider open={open} setOpen={setOpen} animate={animate}>
      {children}
    </SidebarProvider>
  );
};

export const SidebarBody = (props: React.ComponentProps<typeof motion.div>) => {
  return (
    <>
      <DesktopSidebar {...props} />
      <MobileSidebar {...(props as React.ComponentProps<"div">)} />
    </>
  );
};

export const DesktopSidebar = ({
  className,
  children,
  ...props
}: React.ComponentProps<typeof motion.div>) => {
  const { open, setOpen, animate } = useSidebar();
  return (
    <>
      <motion.div
        className={cn(
          "h-full px-4 py-4 hidden  md:flex md:flex-col bg-neutral-100 dark:bg-neutral-800 w-[300px] shrink-0",
          className
        )}
        animate={{
          width: animate ? (open ? "300px" : "60px") : "300px",
        }}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node)) {
            setOpen(false);
          }
        }}
        {...props}
      >
        {children}
      </motion.div>
    </>
  );
};

export const MobileSidebar = ({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) => {
  const { open, setOpen } = useSidebar();
  const menuBtnRef = useRef<HTMLButtonElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!open) {
      if (wasOpenRef.current) {
        menuBtnRef.current?.focus();
      }
      wasOpenRef.current = false;
      return;
    }

    wasOpenRef.current = true;
    closeBtnRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, setOpen]);

  return (
    <>
      <div
        className={cn(
          "h-10 px-4 py-4 flex flex-row md:hidden  items-center justify-between bg-neutral-100 dark:bg-neutral-800 w-full",
          className
        )}
        {...props}
      >
        <div className="flex justify-end z-20 w-full">
          <button
            ref={menuBtnRef}
            type="button"
            aria-label="Open account navigation"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="inline-flex items-center justify-center rounded-md p-1 text-neutral-800 dark:text-neutral-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <IconMenu2 aria-hidden="true" />
          </button>
        </div>
        <AnimatePresence>
          {open && (
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Account navigation drawer"
              initial={{ x: "-100%", opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: "-100%", opacity: 0 }}
              transition={{
                duration: 0.3,
                ease: "easeInOut",
              }}
              className={cn(
                "fixed h-full w-full inset-0 bg-white dark:bg-neutral-900 p-10 z-[100] flex flex-col justify-between",
                className
              )}
            >
              <button
                ref={closeBtnRef}
                type="button"
                aria-label="Close account navigation"
                onClick={() => setOpen(false)}
                className="absolute right-10 top-10 z-50 rounded-md p-1 text-neutral-800 dark:text-neutral-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <IconX aria-hidden="true" />
              </button>
              {children}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
};

export const SidebarLink = ({
  link,
  className,
  labelClassName,
  onClick: propOnClick,
  ...restProps
}: {
  link: Links;
  className?: string;
  labelClassName?: string;
  onClick?: (event: React.MouseEvent) => void;
  [key: string]: unknown;
}) => {
  const { open, animate } = useSidebar();
  const inRouter = useInRouterContext();
  const safeHref = sanitizeNavUrl(link.href || "#");
  const isButtonAction = typeof link.onClick === "function" && (!link.href || link.href === "#");
  const isInternalRoute = inRouter && safeHref.startsWith("/");

  const handleClick = (event: React.MouseEvent) => {
    link.onClick?.(event);
    propOnClick?.(event);
  };

  const sharedClassName = cn(
    "flex items-center justify-start gap-2  group/sidebar py-2",
    className
  );

  const labelElement = (
    <motion.span
      animate={{
        display: animate ? (open ? "inline-block" : "none") : "inline-block",
        opacity: animate ? (open ? 1 : 0) : 1,
      }}
      className={cn(
        "text-neutral-700 dark:text-neutral-200 text-sm group-hover/sidebar:translate-x-1 transition duration-150 whitespace-pre inline-block !p-0 !m-0",
        labelClassName
      )}
    >
      {link.label}
    </motion.span>
  );

  if (isButtonAction) {
    return (
      <button
        type="button"
        aria-label={link.label}
        onClick={handleClick}
        className={cn(sharedClassName, "w-full text-left")}
        {...restProps}
      >
        {link.icon}
        {labelElement}
      </button>
    );
  }

  if (isInternalRoute) {
    return (
      <Link
        to={safeHref}
        aria-label={link.label}
        onClick={handleClick}
        className={sharedClassName}
        {...restProps}
      >
        {link.icon}
        {labelElement}
      </Link>
    );
  }

  return (
    <a
      href={safeHref}
      aria-label={link.label}
      onClick={handleClick}
      className={sharedClassName}
      {...restProps}
    >
      {link.icon}
      {labelElement}
    </a>
  );
};
