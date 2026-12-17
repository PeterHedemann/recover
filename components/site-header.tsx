import Link from "next/link";
import { ArrowUpRight, BookOpen, LogOut, Menu, Settings, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SignOutAction } from "@/lib/actions/signout";

function AccountActions() {
  const actionClass = "max-sm:h-11 max-sm:w-full max-sm:justify-start";
  return (
    <>
      <Button asChild variant="ghost" size="sm" className={actionClass}>
        <Link href="/settings"><Settings size={15} /> Settings</Link>
      </Button>
      <Button asChild variant="ghost" size="sm" className={actionClass}>
        <Link href="/settings/account"><UserRound size={15} /> Account</Link>
      </Button>
      <form action={SignOutAction}>
        <Button variant="ghost" size="sm" className={actionClass}>
          <LogOut size={15} /> Sign out
        </Button>
      </form>
    </>
  );
}

export function SiteHeader({ name }: { name?: string }) {
  return (
    <header className="border-b bg-background/90">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <Link
          href="/"
          className="flex items-center gap-2.5 text-xl font-semibold tracking-tight"
        >
          <span className="rounded-lg bg-primary p-2 text-primary-foreground">
            <BookOpen size={20} />
          </span>
          recover
        </Link>
        {name ? (
          <nav aria-label="Account">
            <div className="hidden items-center gap-4 sm:flex">
              <AccountActions />
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-11 sm:hidden"
              aria-label="Account menu"
              popoverTarget="account-menu"
            >
              <Menu className="size-6" />
            </Button>
            <div
              id="account-menu"
              popover="auto"
              className="absolute inset-auto top-18 right-5 m-0 w-48 rounded-lg border bg-popover p-2 text-popover-foreground shadow-lg sm:hidden"
            >
              <AccountActions />
            </div>
          </nav>
        ) : (
          <Button asChild variant="ghost">
            <Link href="/signin">
              Sign in <ArrowUpRight size={16} />
            </Link>
          </Button>
        )}
      </div>
    </header>
  );
}
