import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val gameAssets = layout.buildDirectory.dir("generated/gameAssets")
val copyGame by tasks.registering(Sync::class) {
    from(rootProject.projectDir.parentFile) {
        include("index.html", "sounds/*.mp3")
    }
    into(gameAssets)
}

android {
    namespace = "br.com.otavio.patience"
    compileSdk = 36

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        applicationId = "br.com.otavio.patience"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "1.0"
    }

    sourceSets.getByName("main").assets.srcDir(gameAssets)
}

kotlin {
    compilerOptions.jvmTarget.set(JvmTarget.JVM_17)
}

tasks.named("preBuild") {
    dependsOn(copyGame)
}

dependencies {
    implementation("androidx.activity:activity-ktx:1.13.1")
    implementation("androidx.webkit:webkit:1.18.0")
}
