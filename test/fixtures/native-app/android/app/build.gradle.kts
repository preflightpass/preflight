plugins {
    alias(libs.plugins.android.application)
}

android {
    namespace = "app.tidylist"
    compileSdk = 36
    defaultConfig {
        applicationId = "app.tidylist"
        minSdk = 24
        targetSdk = libs.versions.targetSdk.get().toInt()
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }
}

dependencies {
    implementation(libs.revenuecat)
}
