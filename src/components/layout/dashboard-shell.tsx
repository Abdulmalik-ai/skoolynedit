"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useAuth } from "@/components/providers/auth-provider"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet"
import { ThemeToggle } from "@/components/shared/theme-toggle"
import { NotificationBell } from "@/components/shared/notification-bell"
import { cn } from "@/lib/utils"
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  UserCircle,
  Search,
  Bell,
} from "lucide-react"
import { Input } from "@/components/ui/input"

interface NavItem {
  label: string
  href: string
  icon: React.ReactNode
}

interface DashboardShellProps {
  children: React.ReactNode
  navItems: NavItem[]
  roleLabel: string
  roleColor: string
}

export function DashboardShell({ children, navItems, roleLabel, roleColor }: DashboardShellProps) {
  const { user, logout } = useAuth()
  const pathname = usePathname()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")

  const navList = (
    <nav className="flex-1 space-y-1 px-3 py-4">
      {navItems.map((item) => {
        const isActive = pathname.startsWith(item.href)
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileOpen(false)}
            className={cn(
              "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200",
              "hover:bg-slate-100 dark:hover:bg-slate-800",
              isActive
                ? "bg-gradient-to-r from-blue-600/10 to-blue-600/5 text-blue-600 dark:text-blue-400 border-l-2 border-blue-600"
                : "text-slate-600 dark:text-slate-300 border-l-2 border-transparent"
            )}
          >
            <span className={cn("transition-colors", isActive ? "text-blue-600 dark:text-blue-400" : "text-slate-500")}>
              {item.icon}
            </span>
            {!collapsed && <span className="truncate">{item.label}</span>}
            {!collapsed && isActive && (
              <div className="ml-auto w-1.5 h-1.5 rounded-full bg-blue-600" />
            )}
          </Link>
        )
      })}
    </nav>
  )

  return (
    <div className="min-h-screen flex bg-slate-50/50 dark:bg-slate-950">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden lg:flex flex-col border-r border-slate-200/60 dark:border-slate-800/60 bg-white dark:bg-slate-900 transition-all duration-300 shadow-lg",
          collapsed ? "w-20" : "w-72"
        )}
      >
        <div className="h-20 flex items-center justify-between px-5 border-b border-slate-200/60 dark:border-slate-800/60">
          {!collapsed && (
            <Link href="/" className="flex items-center gap-3">
              <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-md bg-gradient-to-br from-blue-600 to-blue-700")}>
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <span className="block font-bold text-lg text-slate-900 dark:text-white">Skoolyn</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400 capitalize">{roleLabel}</span>
              </div>
            </Link>
          )}
          {collapsed && (
            <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-md bg-gradient-to-br from-blue-600 to-blue-700 mx-auto")}>
              <BookOpen className="w-5 h-5" />
            </div>
          )}
          <Button 
            variant="ghost" 
            size="icon" 
            onClick={() => setCollapsed(!collapsed)} 
            className="ml-auto h-8 w-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </Button>
        </div>

        {navList}

        <div className={cn("p-4 border-t border-slate-200/60 dark:border-slate-800/60 bg-slate-50/50 dark:bg-slate-900/50", collapsed && "justify-center")}>
          <div className={cn("flex items-center gap-3", collapsed && "justify-center")}>
            <Avatar className="w-9 h-9 ring-2 ring-white dark:ring-slate-800 shadow-sm">
              <AvatarImage src={user?.avatar || undefined} />
              <AvatarFallback className="bg-gradient-to-br from-blue-600 to-blue-700 text-white text-sm font-semibold">
                {user?.name?.charAt(0) || "U"}
              </AvatarFallback>
            </Avatar>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold truncate text-slate-900 dark:text-white">{user?.name}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 capitalize">{user?.role?.toLowerCase()}</p>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Sidebar */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetTrigger asChild>
          <Button variant="ghost" size="icon" className="lg:hidden fixed top-4 left-4 z-50 h-10 w-10 rounded-xl bg-white shadow-md">
            <Menu className="w-5 h-5" />
          </Button>
        </SheetTrigger>
        <SheetContent side="left" className="w-72 p-0 flex flex-col">
          <div className="h-20 flex items-center px-5 border-b border-slate-200 dark:border-slate-800 bg-white">
            <Link href="/" className="flex items-center gap-3">
              <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-md bg-gradient-to-br from-blue-600 to-blue-700")}>
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <span className="block font-bold text-lg text-slate-900 dark:text-white">Skoolyn</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400 capitalize">{roleLabel}</span>
              </div>
            </Link>
          </div>
          {navList}
        </SheetContent>
      </Sheet>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-40 h-20 flex items-center justify-between px-6 lg:px-8 border-b border-slate-200/60 dark:border-slate-800/60 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl">
          <div className="flex items-center gap-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <Input
                type="search"
                placeholder="Search..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-64 pl-9 h-10 rounded-xl border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:border-blue-500 focus:ring-blue-500/20"
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Button variant="ghost" size="icon" className="relative h-10 w-10 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800">
              <Bell className="w-5 h-5 text-slate-600 dark:text-slate-300" />
              <span className="absolute top-2 right-2 w-2 h-2 bg-red-500 rounded-full ring-2 ring-white dark:ring-slate-900" />
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="relative h-10 w-10 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800">
                  <Avatar className="h-10 w-10 ring-2 ring-slate-200 dark:ring-slate-700">
                    <AvatarImage src={user?.avatar || undefined} />
                    <AvatarFallback className="bg-gradient-to-br from-blue-600 to-blue-700 text-white font-semibold">
                      {user?.name?.charAt(0) || "U"}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 rounded-xl shadow-lg border-slate-200 dark:border-slate-800">
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col space-y-1">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{user?.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{user?.email}</p>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator className="bg-slate-200 dark:bg-slate-800" />
                <DropdownMenuItem asChild className="rounded-lg">
                  <Link href="/settings" className="flex items-center">
                    <Settings className="mr-2 h-4 w-4" />
                    Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="rounded-lg">
                  <Link href="/profile" className="flex items-center">
                    <UserCircle className="mr-2 h-4 w-4" />
                    Profile
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator className="bg-slate-200 dark:bg-slate-800" />
                <DropdownMenuItem onClick={logout} className="text-red-600 focus:text-red-600 rounded-lg">
                  <LogOut className="mr-2 h-4 w-4" />
                  Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="flex-1 p-6 lg:p-8 overflow-auto">{children}</main>
      </div>
    </div>
  )
}
