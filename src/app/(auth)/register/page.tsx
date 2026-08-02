"use client"

import { useState, useRef, useEffect } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { GoogleOAuthProvider, GoogleLogin } from "@react-oauth/google"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { toast } from "sonner"
import { BookOpen, Eye, EyeOff, Loader2, Mail, Phone, UserCircle, GraduationCap, Upload, Camera } from "lucide-react"

function setTokenCookie(token: string) {
  const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toUTCString()
  document.cookie = `skoolyn_token=${token}; expires=${expires}; path=/; SameSite=Lax`
}

interface Course {
  id: string
  title: string
  description?: string
  price: number
  is_free: boolean
  category?: string
  thumbnail_url?: string
}

export default function RegisterPage() {
  const router = useRouter()
  const [role, setRole] = useState<"STUDENT" | "TEACHER">("STUDENT")
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [phone, setPhone] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [avatarPreview, setAvatarPreview] = useState("")
  const fileRef = useRef<HTMLInputElement>(null)
  
  const [courses, setCourses] = useState<Course[]>([])
  const [selectedCourse, setSelectedCourse] = useState<string>("")
  const [loadingCourses, setLoadingCourses] = useState(true)

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search)
      const courseId = params.get("course")
      if (courseId) {
        setSelectedCourse(courseId)
      }
    }
    fetchCourses()
  }, [])

  const fetchCourses = async () => {
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/courses`)
      const data = await res.json()
      if (data.success && Array.isArray(data.data)) {
        setCourses(data.data)
      }
    } catch (err) {
      console.error("Error fetching courses:", err)
    } finally {
      setLoadingCourses(false)
    }
  }

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!name || !email || !password) {
      toast.error("Please fill all required fields")
      return
    }
    if (password.length < 6) {
      toast.error("Password must be at least 6 characters")
      return
    }
    if (role === "STUDENT" && !selectedCourse) {
      toast.error("Please select a course to proceed")
      return
    }
    
    setIsLoading(true)
    
    const payload = {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password: password,
      role: role,
      phone: phone.trim()
    }

    const apiUrl = `${process.env.NEXT_PUBLIC_API_URL}/api/auth/register`
    
    console.log("[REGISTER] Sending to:", apiUrl)
    console.log("[REGISTER] Payload:", payload)

    try {
      const res = await fetch(apiUrl, { 
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload)
      })
      
      console.log("[REGISTER] Status:", res.status)
      
      const responseText = await res.text()
      console.log("[REGISTER] Response:", responseText)

      let result
      try {
        result = JSON.parse(responseText)
      } catch {
        console.error("[REGISTER] Invalid JSON response:", responseText.substring(0, 200))
        toast.error("Server error. Please try again later.")
        setIsLoading(false)
        return
      }

      if (result.success) {
        const access = result.data?.access || result.data?.tokens?.access
        
        if (access) {
          setTokenCookie(access)
          toast.success("Registration successful!")
          
          if (selectedCourse) {
            try {
              const enrollRes = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/payments/initialize`, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "Authorization": `Bearer ${access}`
                },
                body: JSON.stringify({ courseId: selectedCourse })
              })
              
              const enrollData = await enrollRes.json()
              
              if (enrollData.success) {
                if (enrollData.isFree) {
                  toast.success("You're now enrolled!")
                  router.push("/student/dashboard")
                } else if (enrollData.data?.authorization_url) {
                  window.location.href = enrollData.data.authorization_url
                } else {
                  router.push("/student/dashboard")
                }
              } else {
                toast.error(enrollData.message || "Enrollment failed")
                router.push("/student/dashboard")
              }
            } catch {
              router.push("/student/dashboard")
            }
          } else {
            router.push("/student/dashboard")
          }
        } else {
          toast.error("Registration succeeded but login failed. Please login manually.")
          router.push("/login")
        }
      } else {
        toast.error(result.message || "Registration failed")
      }
    } catch (err: any) {
      console.error("[REGISTER] Error:", err.message)
      toast.error("Network error. Please try again.")
    } finally {
      setIsLoading(false)
    }
  }

  const handleGoogleSuccess = async (credentialResponse: any) => {
    setIsLoading(true)
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/auth/google`, { 
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential: credentialResponse.credential }),
      })
      const result = await res.json()
      
      if (result.success && result.data?.access) {
        setTokenCookie(result.data.access)
        toast.success("Welcome!")
        
        if (selectedCourse) {
          try {
            const enrollRes = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/payments/initialize`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${result.data.access}`
              },
              body: JSON.stringify({ courseId: selectedCourse })
            })
            const enrollData = await enrollRes.json()
            
            if (enrollData.success) {
              if (enrollData.isFree) {
                router.push("/student/dashboard")
              } else if (enrollData.data?.authorization_url) {
                window.location.href = enrollData.data.authorization_url
              } else {
                router.push("/student/dashboard")
              }
            } else {
              router.push("/student/dashboard")
            }
          } catch {
            router.push("/student/dashboard")
          }
        } else {
          router.push("/student/dashboard")
        }
      } else {
        toast.error(result.message || "Google login failed")
      }
    } catch {
      toast.error("Google login failed")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center gap-2 font-bold text-xl">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center text-white">
              <BookOpen className="w-5 h-5" />
            </div>
            Skoolyn
          </Link>
        </div>

        <Card className="border-0 shadow-lg">
          <CardHeader className="text-center">
            <CardTitle>Create Account</CardTitle>
            <CardDescription>
              {selectedCourse ? "Register & enroll in your course" : "Join the learning community"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex justify-center">
              <GoogleOAuthProvider clientId={process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || ""}>
                <GoogleLogin 
                  onSuccess={handleGoogleSuccess} 
                  onError={() => toast.error("Google login failed")} 
                  theme="outline" 
                  size="large" 
                  width="100%" 
                  text="continue_with" 
                />
              </GoogleOAuthProvider>
            </div>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <Separator className="w-full" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-white dark:bg-slate-900 px-2 text-slate-500">
                  Or register with email
                </span>
              </div>
            </div>

            <form onSubmit={handleRegister} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <button 
                  type="button" 
                  onClick={() => setRole("STUDENT")} 
                  className={`flex flex-col items-center justify-center p-4 border-2 rounded-xl transition-all ${
                    role === "STUDENT" 
                      ? "border-primary bg-primary/5 dark:bg-primary/10" 
                      : "border-slate-200 dark:border-slate-700 hover:border-primary/50"
                  }`}
                >
                  <UserCircle className="h-6 w-6 mb-2 text-primary" />
                  <span className="text-sm font-medium">Student</span>
                </button>
                <button 
                  type="button" 
                  onClick={() => setRole("TEACHER")} 
                  className={`flex flex-col items-center justify-center p-4 border-2 rounded-xl transition-all ${
                    role === "TEACHER" 
                      ? "border-orange-500 bg-orange-50 dark:bg-orange-900/20" 
                      : "border-slate-200 dark:border-slate-700 hover:border-orange-500/50"
                  }`}
                >
                  <GraduationCap className="h-6 w-6 mb-2 text-orange-500" />
                  <span className="text-sm font-medium">Teacher</span>
                </button>
              </div>

              <div className="flex justify-center">
                <div className="relative cursor-pointer group" onClick={() => fileRef.current?.click()}>
                  <div className="w-20 h-20 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center overflow-hidden border-2 border-dashed border-slate-300">
                    {avatarPreview ? (
                      <img src={avatarPreview} alt="Avatar" className="w-full h-full object-cover" />
                    ) : (
                      <Camera className="w-6 h-6 text-slate-400" />
                    )}
                  </div>
                  <div className="absolute bottom-0 right-0 w-6 h-6 rounded-full bg-primary flex items-center justify-center text-white">
                    <Upload className="w-3 h-3" />
                  </div>
                </div>
                <input 
                  type="file" 
                  ref={fileRef} 
                  accept="image/*" 
                  className="hidden" 
                  onChange={() => {
                    const file = fileRef.current?.files?.[0]
                    if (file) setAvatarPreview(URL.createObjectURL(file))
                  }} 
                />
              </div>
              <p className="text-center text-xs text-slate-400">
                {avatarPreview ? "Photo selected" : "Click to upload profile photo (optional)"}
              </p>

              <div className="space-y-2">
                <Label htmlFor="name">Full Name <span className="text-red-500">*</span></Label>
                <Input 
                  id="name" 
                  placeholder="John Doe" 
                  value={name} 
                  onChange={(e) => setName(e.target.value)} 
                  required 
                  disabled={isLoading}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">Email <span className="text-red-500">*</span></Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input 
                    id="email" 
                    type="email" 
                    placeholder="name@example.com" 
                    className="pl-9" 
                    value={email} 
                    onChange={(e) => setEmail(e.target.value)} 
                    required 
                    disabled={isLoading}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="phone">Phone (optional)</Label>
                <div className="relative">
                  <Phone className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input 
                    id="phone" 
                    placeholder="+234 800 000 0000" 
                    className="pl-9" 
                    value={phone} 
                    onChange={(e) => setPhone(e.target.value)} 
                    disabled={isLoading}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Password <span className="text-red-500">*</span></Label>
                <div className="relative">
                  <Input 
                    id="password" 
                    type={showPassword ? "text" : "password"} 
                    placeholder="Min 6 characters" 
                    className="pr-10" 
                    value={password} 
                    onChange={(e) => setPassword(e.target.value)} 
                    required 
                    disabled={isLoading}
                  />
                  <button 
                    type="button" 
                    onClick={() => setShowPassword(!showPassword)} 
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {role === "STUDENT" && (
                <div className="space-y-2 border-t pt-4 mt-4">
                  <Label htmlFor="course">
                    Select a Course <span className="text-red-500">*</span>
                  </Label>
                  {loadingCourses ? (
                    <div className="flex items-center justify-center py-4">
                      <Loader2 className="h-5 w-5 animate-spin text-slate-400 mr-2" />
                      <span className="text-sm text-slate-500">Loading courses...</span>
                    </div>
                  ) : courses.length === 0 ? (
                    <div className="text-center py-4">
                      <p className="text-sm text-slate-500">No courses available.</p>
                      <p className="text-xs text-slate-400">Register now, enroll later.</p>
                    </div>
                  ) : (
                    <>
                      <select
                        id="course"
                        value={selectedCourse}
                        onChange={(e) => setSelectedCourse(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-50"
                        disabled={isLoading}
                      >
                        <option value="">-- Choose a course --</option>
                        {courses.map((course) => (
                          <option key={course.id} value={course.id}>
                            {course.title} {course.is_free ? '(Free)' : `(NGN ${course.price.toLocaleString()})`}
                          </option>
                        ))}
                      </select>
                    </>
                  )}
                </div>
              )}

              <Button 
                type="submit" 
                className="w-full" 
                disabled={isLoading || (role === "STUDENT" && !selectedCourse)}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    Creating Account...
                  </>
                ) : (
                  `Create Account${selectedCourse ? ' & Enroll' : ''}`
                )}
              </Button>
            </form>
          </CardContent>
          <CardFooter className="flex justify-center">
            <p className="text-sm text-slate-500">
              Already have an account?{" "}
              <Link href="/login" className="text-primary font-semibold hover:underline">
                Sign in
              </Link>
            </p>
          </CardFooter>
        </Card>
      </div>
    </div>
  )
}