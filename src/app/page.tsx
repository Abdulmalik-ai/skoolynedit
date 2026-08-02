import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { BookOpen, Video, Users, CreditCard, Award, Zap, BarChart3, Globe, ArrowRight, CheckCircle2, Play } from "lucide-react"

export const dynamic = 'force-dynamic'

async function getCourses() {
  try {
    const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
    console.log('Fetching courses from:', baseUrl)
    
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 10000) // 10 second timeout
    
    const res = await fetch(`${baseUrl}/api/courses`, { 
      cache: 'no-store',
      signal: controller.signal,
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json'
      }
    })
    
    clearTimeout(timeoutId)
    
    if (!res.ok) {
      console.error('API Error - Status:', res.status, res.statusText)
      return []
    }
    
    const data = await res.json()
    console.log('Courses fetched successfully:', data.success ? 'Yes' : 'No', 'Count:', data.data?.length || 0)
    return data.success && Array.isArray(data.data) ? data.data : []
  } catch (err) {
    if (err instanceof Error) {
      if (err.name === 'AbortError') {
        console.error('API request timeout - took longer than 10 seconds')
      } else {
        console.error('Error fetching courses:', err.message)
      }
    }
    return []
  }
}

export default async function LandingPage() {
  const courses = await getCourses()

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
      {/* Navbar */}
      <header className="sticky top-0 z-50 border-b border-slate-200/50 dark:border-slate-800/50 bg-white/70 dark:bg-slate-950/70 backdrop-blur-xl supports-[backdrop-filter]:bg-white/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-primary-600 flex items-center justify-center text-white shadow-lg shadow-primary/25 transition-transform group-hover:scale-110">
              <BookOpen className="w-5 h-5" />
            </div>
            <span className="text-slate-900 dark:text-white font-bold text-xl tracking-tight">
              Skoolyn
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/login">
              <Button variant="ghost" className="font-medium hover:bg-slate-100 dark:hover:bg-slate-800">Sign In</Button>
            </Link>
            <Link href="/register">
              <Button className="bg-gradient-to-r from-primary to-primary-600 hover:from-primary-600 hover:to-primary shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/30 transition-all duration-300">
                Get Started
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section with Image */}
      <section className="relative w-full overflow-hidden bg-gradient-to-b from-slate-900 to-slate-800">
        {/* Background Image - Optimized for mobile responsiveness */}
        <div className="absolute inset-0 h-screen sm:h-auto md:h-screen w-full">
          <img 
            src="/hero.png"
            alt="Skoolyn L.E.A.R.N Platform"
            className="w-full h-full object-cover object-right sm:object-center"
            loading="eager"
          />
          {/* Gradient overlay for text readability */}
          <div className="absolute inset-0 bg-gradient-to-b from-black/0 via-black/0 to-black/0" />
        </div>
        
        {/* Hero Content */}
        <div className="relative h-screen sm:h-auto md:h-screen w-full flex flex-col items-center justify-center px-4 sm:px-6 lg:px-8 text-center">
          <div className="max-w-3xl mx-auto z-10 space-y-6">
            
          </div>
        </div>
      </section>

      {/* Stats Section */}
      <section className="py-16 bg-white dark:bg-slate-900 border-y border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            {[
              { value: "10K+", label: "Active Students" },
              { value: "500+", label: "Expert Teachers" },
              { value: "1000+", label: "Courses Available" },
              { value: "95%", label: "Success Rate" },
            ].map((stat, i) => (
              <div key={i} className="text-center">
                <div className="text-3xl md:text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-primary to-secondary">
                  {stat.value}
                </div>
                <div className="mt-2 text-sm text-slate-600 dark:text-slate-400 font-medium">
                  {stat.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Courses Section */}
      <section className="py-24 relative">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-sm font-medium mb-4">
              {courses.length > 0 ? 'Popular Courses' : 'Explore Our Courses'}
            </div>
            <h2 className="text-4xl md:text-5xl font-bold text-slate-900 dark:text-white tracking-tight">
              {courses.length > 0 ? 'Start Learning Today' : 'Browse Our Course Catalog'}
            </h2>
            <p className="mt-6 text-lg text-slate-600 dark:text-slate-400 max-w-2xl mx-auto">
              {courses.length > 0 
                ? 'Choose from our most popular courses taught by expert instructors'
                : 'Our platform offers a wide variety of courses. Sign in or create an account to explore them all.'
              }
            </p>
          </div>
          
          {courses.length > 0 ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {courses.map((course: any, i: number) => (
                  <Card key={course.id || i} className="group border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden hover:shadow-2xl hover:-translate-y-1 transition-all duration-300">
                    {course.thumbnail_url && (
                      <div className="relative h-48 overflow-hidden bg-slate-200 dark:bg-slate-800">
                        <img src={course.thumbnail_url} alt={course.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                        <div className="absolute top-3 right-3">
                          <span className={`px-3 py-1 rounded-full text-xs font-semibold ${course.is_free ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' : 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'}`}>
                            {course.is_free ? 'Free' : `₦${course.price}`}
                          </span>
                        </div>
                      </div>
                    )}
                    <CardHeader>
                      <div className="flex items-start justify-between mb-2">
                        <div className="text-xs px-2 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-medium">
                          {course.category || 'Uncategorized'}
                        </div>
                      </div>
                      <CardTitle className="line-clamp-2 text-lg">{course.title}</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-2">
                        {course.description || 'Quality content awaits'}
                      </p>
                      <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
                        <div className="flex items-center gap-2">
                          {course.enrollment_count && (
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              {course.enrollment_count} students
                            </span>
                          )}
                        </div>
                        <Link href={`/register?course=${course.id}`} className="inline-block">
                          <Button size="sm" variant="outline" className="group/btn">
                            <Play className="w-3 h-3 mr-1 group-hover/btn:translate-x-0.5 transition-transform" />
                            Enroll
                          </Button>
                        </Link>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
              
              <div className="text-center mt-12">
                <Link href="/register">
                  <Button size="lg" variant="outline" className="group">
                    Browse All Courses
                    <ArrowRight className="ml-2 w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </Button>
                </Link>
              </div>
            </>
          ) : (
            <div className="text-center py-12 px-4">
              <p className="text-slate-600 dark:text-slate-400 mb-6 text-lg">
                Explore our comprehensive course catalog by signing in or creating an account.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Link href="/register">
                  <Button size="lg" className="w-full sm:w-auto bg-gradient-to-r from-primary to-secondary hover:from-primary-600 hover:to-secondary-600">
                    Create Account
                    <ArrowRight className="ml-2 w-4 h-4" />
                  </Button>
                </Link>
                <Link href="/login">
                  <Button size="lg" variant="outline" className="w-full sm:w-auto">
                    Sign In
                  </Button>
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Features Section */}
      <section className="py-24 relative">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-20">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-sm font-medium mb-4">
              Powerful Features
            </div>
            <h2 className="text-4xl md:text-5xl font-bold text-slate-900 dark:text-white tracking-tight">
              Everything You Need to Succeed
            </h2>
            <p className="mt-6 text-lg text-slate-600 dark:text-slate-400 max-w-2xl mx-auto">
              Built for students, teachers, and administrators with cutting-edge technology
            </p>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[
              {
                icon: Video,
                title: "Live Video Classes",
                desc: "Join interactive sessions with Jitsi Meet integration and real-time chat powered by Socket.io.",
                color: "from-blue-500 to-cyan-500",
              },
              {
                icon: CreditCard,
                title: "Secure Payments",
                desc: "Paystack-powered checkout for course purchases in NGN. Instant enrollment on successful payment.",
                color: "from-green-500 to-emerald-500",
              },
              {
                icon: Award,
                title: "Auto-Graded Tests",
                desc: "Multiple choice tests with instant scoring, timed auto-submission, and detailed feedback.",
                color: "from-purple-500 to-pink-500",
              },
              {
                icon: Users,
                title: "Community Groups",
                desc: "Create or join student groups, post updates, comment, and collaborate on projects.",
                color: "from-orange-500 to-red-500",
              },
              {
                icon: BarChart3,
                title: "Rich Analytics",
                desc: "Track progress, earnings, completion rates, and platform growth with beautiful dashboards.",
                color: "from-indigo-500 to-blue-500",
              },
              {
                icon: Globe,
                title: "Mobile-First Design",
                desc: "Fully responsive interface built with Tailwind CSS. Learn on any device, anywhere.",
                color: "from-teal-500 to-cyan-500",
              },
            ].map((feature, i) => (
              <Card 
                key={i} 
                className="group border border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm hover:shadow-2xl hover:shadow-primary/10 hover:-translate-y-1 transition-all duration-300 overflow-hidden"
              >
                <CardHeader className="pb-4">
                  <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${feature.color} flex items-center justify-center text-white mb-4 shadow-lg group-hover:scale-110 transition-transform duration-300`}>
                    <feature.icon className="w-6 h-6" />
                  </div>
                  <CardTitle className="text-xl font-bold">{feature.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed">{feature.desc}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works Section */}
      <section className="py-24 bg-gradient-to-br from-slate-50 to-white dark:from-slate-900 dark:to-slate-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl md:text-5xl font-bold text-slate-900 dark:text-white tracking-tight">
              How It Works
            </h2>
            <p className="mt-6 text-lg text-slate-600 dark:text-slate-400">
              Get started in three simple steps
            </p>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-12">
            {[
              { step: "01", title: "Create Account", desc: "Sign up for free and set up your profile in minutes" },
              { step: "02", title: "Browse Courses", desc: "Explore thousands of courses taught by expert instructors" },
              { step: "03", title: "Start Learning", desc: "Enroll, watch lessons, and track your progress" },
            ].map((item, i) => (
              <div key={i} className="relative text-center">
                <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-primary to-secondary text-white text-2xl font-bold mb-6 shadow-xl shadow-primary/25">
                  {item.step}
                </div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-3">{item.title}</h3>
                <p className="text-slate-600 dark:text-slate-400">{item.desc}</p>
                {i < 2 && (
                  <div className="hidden md:block absolute top-8 left-full w-full h-0.5 bg-gradient-to-r from-primary/50 to-transparent" />
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-24 relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-primary to-secondary opacity-10" />
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white dark:bg-slate-900 shadow-lg mb-8">
            <Zap className="w-5 h-5 text-yellow-500" />
            <span className="font-semibold text-slate-900 dark:text-white">Limited Time Offer</span>
          </div>
          <h2 className="text-4xl md:text-5xl font-bold text-slate-900 dark:text-white tracking-tight">
            Ready to Transform Your Learning Journey?
          </h2>
          <p className="mt-6 text-xl text-slate-600 dark:text-slate-400 max-w-2xl mx-auto">
            Join thousands of students and teachers already succeeding on Skoolyn L.E.A.R.N today.
          </p>
          <div className="mt-10">
            <Link href="/register">
              <Button size="lg" className="bg-gradient-to-r from-primary to-secondary hover:from-primary-600 hover:to-secondary-600 text-white text-lg px-12 py-7 shadow-2xl shadow-primary/30 hover:shadow-3xl hover:shadow-primary/40 transition-all duration-300 group">
                Create Free Account Now
                <ArrowRight className="ml-2 w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
            <div className="md:col-span-2">
              <Link href="/" className="flex items-center gap-2 mb-4">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-primary-600 flex items-center justify-center text-white">
                  <BookOpen className="w-5 h-5" />
                </div>
                <span className="text-slate-900 dark:text-white font-bold text-lg">
                  Skoolyn
                </span>
              </Link>
              <p className="text-slate-600 dark:text-slate-400 text-sm leading-relaxed max-w-md">
                Empowering learners and educators across Africa with cutting-edge technology and world-class education.
              </p>
            </div>
            <div>
              <h4 className="font-semibold text-slate-900 dark:text-white mb-4">Quick Links</h4>
              <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
                <li><Link href="/courses" className="hover:text-primary transition-colors">Courses</Link></li>
                <li><Link href="/teachers" className="hover:text-primary transition-colors">Teachers</Link></li>
                <li><Link href="/about" className="hover:text-primary transition-colors">About Us</Link></li>
                <li><Link href="/contact" className="hover:text-primary transition-colors">Contact</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-slate-900 dark:text-white mb-4">Support</h4>
              <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
                <li><Link href="/help" className="hover:text-primary transition-colors">Help Center</Link></li>
                <li><Link href="/privacy" className="hover:text-primary transition-colors">Privacy Policy</Link></li>
                <li><Link href="/terms" className="hover:text-primary transition-colors">Terms of Service</Link></li>
              </ul>
            </div>
          </div>
          <div className="pt-8 border-t border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
            <p>Skoolyn L.E.A.R.N &copy; {new Date().getFullYear()}. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  )
}