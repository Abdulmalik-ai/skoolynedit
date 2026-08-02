"use client"

import { useEffect, useRef, useState } from "react"
import { useAuth } from "@/components/providers/auth-provider"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { ThemeSettings } from "@/components/shared/theme-settings"
import { toast } from "sonner"
import { Loader2, Upload, User, Lock, LogOut } from "lucide-react"
import { useRouter } from "next/navigation"

export default function SettingsPage() {
  const router = useRouter()
  const { user, setUser, logout } = useAuth()
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [avatar, setAvatar] = useState<string | null>(null)
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(false)
  const [passwordLoading, setPasswordLoading] = useState(false)
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const fileRef = useRef<HTMLInputElement>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)

  useEffect(() => {
    if (user) {
      setName(user.name || "")
      setPhone((user as any).phone || "")
      setAvatar(user.avatar || null)
    }
  }, [user])

  const handleAvatarSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    
    setAvatarFile(file)
    const reader = new FileReader()
    reader.onload = (event) => {
      const url = event.target?.result as string
      setPreviewUrl(url)
      setAvatar(url)
    }
    reader.readAsDataURL(file)
  }

  const handleUpdate = async () => {
    setLoading(true)
    try {
      const formData = new FormData()
      formData.append("name", name)
      formData.append("phone", phone)
      if (avatarFile) {
        formData.append("avatar", avatarFile)
      }

      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/user/profile`, { 
        credentials: 'include',  
        method: "PATCH", 
        body: formData 
      })
      const data = await res.json()
      if (!data.success) {
        toast.error(data.message)
        return
      }
      toast.success("Profile updated successfully!")
      setUser({ 
        ...user!, 
        name, 
        avatar: data.data.avatar || (previewUrl || avatar)
      } as any)
      setAvatarFile(null)
      setPreviewUrl(null)
    } catch (err) {
      console.error("Update failed:", err)
      toast.error("Failed to update profile")
    } finally {
      setLoading(false)
    }
  }

  const handlePasswordChange = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      toast.error("Please fill all password fields")
      return
    }
    if (newPassword !== confirmPassword) {
      toast.error("New passwords don't match")
      return
    }
    if (newPassword.length < 6) {
      toast.error("Password must be at least 6 characters")
      return
    }

    setPasswordLoading(true)
    try {
      // This endpoint needs to be implemented in the backend
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/user/change-password`, {
        credentials: 'include',
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      })
      const data = await res.json()
      if (!data.success) {
        toast.error(data.message || "Failed to change password")
        return
      }
      toast.success("Password changed successfully!")
      setCurrentPassword("")
      setNewPassword("")
      setConfirmPassword("")
    } catch (err) {
      console.error("Password change failed:", err)
      toast.error("Failed to change password")
    } finally {
      setPasswordLoading(false)
    }
  }

  const handleLogout = async () => {
    await logout()
    toast.success("Logged out successfully")
    router.push("/login")
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Settings</h1>
        <p className="text-slate-500 mt-1">Manage your account and preferences</p>
      </div>

      {/* Profile Section */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><User className="w-5 h-5" /> Profile Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center gap-6">
            <div className="relative cursor-pointer group" onClick={() => fileRef.current?.click()}>
              <Avatar className="w-24 h-24 border-4 border-slate-200">
                <AvatarImage src={previewUrl || avatar || undefined} />
                <AvatarFallback className="bg-primary text-white text-2xl font-bold">
                  {name?.charAt(0) || "U"}
                </AvatarFallback>
              </Avatar>
              <div className="absolute inset-0 bg-black/50 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                <Upload className="w-6 h-6 text-white" />
              </div>
              <input 
                type="file" 
                ref={fileRef} 
                className="hidden" 
                accept="image/*" 
                onChange={handleAvatarSelect}
              />
            </div>
            <div className="flex-1">
              <p className="font-semibold text-lg">{name || "User"}</p>
              <p className="text-sm text-slate-500">{user?.email}</p>
              <p className="text-sm text-slate-500 capitalize">{user?.role?.toLowerCase()}</p>
              <p className="text-xs text-slate-400 mt-2">Click avatar to change profile picture</p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Full Name</Label>
              <Input 
                id="name"
                value={name} 
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your full name"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="phone">Phone Number</Label>
              <Input 
                id="phone"
                value={phone} 
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Enter your phone number"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">Email Address</Label>
              <Input 
                id="email"
                value={user?.email || ""} 
                disabled
                className="bg-slate-50"
              />
              <p className="text-xs text-slate-500">Email cannot be changed</p>
            </div>
          </div>

          <Button 
            onClick={handleUpdate} 
            disabled={loading} 
            className="w-full"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin mr-2" /> 
                Saving...
              </>
            ) : (
              <>
                <User className="w-4 h-4 mr-2" />
                Save Profile Changes
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      {/* Security Section */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Lock className="w-5 h-5" /> Security & Password</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="current-password">Current Password</Label>
            <Input 
              id="current-password"
              type="password" 
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter current password"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="new-password">New Password</Label>
            <Input 
              id="new-password"
              type="password" 
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter new password (min. 6 characters)"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="confirm-password">Confirm New Password</Label>
            <Input 
              id="confirm-password"
              type="password" 
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm new password"
            />
          </div>

          <Button 
            onClick={handlePasswordChange} 
            disabled={passwordLoading}
            variant="outline"
            className="w-full"
          >
            {passwordLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin mr-2" /> 
                Changing...
              </>
            ) : (
              <>
                <Lock className="w-4 h-4 mr-2" />
                Change Password
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      {/* Theme Settings */}
      <ThemeSettings />

      {/* Logout Section */}
      <Card className="border-red-200 bg-red-50">
        <CardHeader>
          <CardTitle className="text-red-900">Logout</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-red-800 mb-4">You will be logged out of your account and redirected to the login page.</p>
          <Button 
            onClick={handleLogout}
            variant="destructive"
            className="w-full"
          >
            <LogOut className="w-4 h-4 mr-2" />
            Logout from Account
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
